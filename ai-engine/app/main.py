from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import uuid
from fastapi import Depends, FastAPI, HTTPException, Query, status
from app.config import settings
from app.ml.job_store import PersistentJobStore
from app.ml.predictor import predict_for_student
from app.ml.trainer import run_training_pipeline
from app.ml.what_if import run_what_if_simulation
from app.schemas import (
    PredictBatchRequest,
    PredictBatchResponse,
    PredictRequest,
    PredictResponse,
    TrainJobAcceptedResponse,
    TrainJobStatusResponse,
    TrainRequest,
    WhatIfRequest,
    WhatIfResponse,
)
from app.security import verify_service_key


app = FastAPI(
    title="CampusConnect AI Predictive Engine",
    version="1.0.0",
    docs_url=None,  # Keep internal microservice docs disabled by default
    redoc_url=None,
)

executor = ThreadPoolExecutor(max_workers=settings.max_workers)
job_store = PersistentJobStore()


def _execute_training_job(job_id: str, req: TrainRequest) -> None:
    record = job_store.get(job_id) or {}
    record["status"] = "running"
    record["started_at"] = datetime.now(timezone.utc).isoformat()
    record["message"] = "Training and chronological validation in progress."
    job_store.save(job_id, record)

    try:
        result = run_training_pipeline(
            institution_token=req.institution_token,
            samples=req.samples,
            forecast_horizon_days=req.forecast_horizon_days,
            risk_score_threshold=req.risk_score_threshold,
        )
        record["status"] = (
            "completed" if result["overall_status"] == "completed" else "insufficient_data"
        )
        record["completed_at"] = datetime.now(timezone.utc).isoformat()
        record["message"] = (
            "Training completed."
            if record["status"] == "completed"
            else "Training halted: insufficient historical data."
        )
        record["result"] = result
        job_store.save(job_id, record)
    except Exception as exc:
        record["status"] = "failed"
        record["completed_at"] = datetime.now(timezone.utc).isoformat()
        record["message"] = "Training job failed."
        record["error"] = str(exc)
        job_store.save(job_id, record)


@app.get("/health")
async def health_check() -> dict:
    ortools_ready = False
    try:
        from ortools.sat.python import cp_model  # noqa: F401

        ortools_ready = True
    except Exception:
        ortools_ready = False

    return {
        "status": "ok",
        "service": "campusconnect-ai-engine",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "ortools_ready": ortools_ready,
        "artifacts_dir_exists": settings.artifacts_dir.exists(),
    }


@app.post(
    "/ml/train",
    response_model=TrainJobAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(verify_service_key)],
)
async def trigger_training(req: TrainRequest) -> TrainJobAcceptedResponse:
    job_id = str(uuid.uuid4())
    record = job_store.create_queued(job_id, req.institution_token, len(req.samples))
    executor.submit(_execute_training_job, job_id, req)
    return TrainJobAcceptedResponse(
        job_id=job_id,
        status="queued",
        institution_token=req.institution_token,
        submitted_at=datetime.fromisoformat(record["submitted_at"]),
        sample_count=len(req.samples),
    )


@app.get(
    "/ml/train/{job_id}",
    response_model=TrainJobStatusResponse,
    dependencies=[Depends(verify_service_key)],
)
async def get_training_status(job_id: str) -> TrainJobStatusResponse:
    record = job_store.get(job_id)
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Training job not found.")
    return TrainJobStatusResponse(**record)


@app.post(
    "/ml/predict",
    response_model=PredictResponse,
    dependencies=[Depends(verify_service_key)],
)
async def predict_single(req: PredictRequest) -> PredictResponse:
    items = predict_for_student(
        institution_token=req.institution_token,
        snapshot=req.snapshot,
        forecast_horizon_days=req.forecast_horizon_days,
        as_of=req.as_of,
        include_subject_predictions=req.include_subject_predictions,
        include_attendance_forecast=req.include_attendance_forecast,
    )
    return PredictResponse(
        institution_token=req.institution_token,
        student_token=req.snapshot.student_token,
        predictions=items,
    )


@app.post(
    "/ml/predict-batch",
    response_model=PredictBatchResponse,
    dependencies=[Depends(verify_service_key)],
)
async def predict_batch(req: PredictBatchRequest) -> PredictBatchResponse:
    results = []
    for snap in req.snapshots:
        items = predict_for_student(
            institution_token=req.institution_token,
            snapshot=snap,
            forecast_horizon_days=req.forecast_horizon_days,
            as_of=req.as_of,
            include_subject_predictions=req.include_subject_predictions,
            include_attendance_forecast=False,
        )
        results.append(
            PredictResponse(
                institution_token=req.institution_token,
                student_token=snap.student_token,
                predictions=items,
            )
        )
    return PredictBatchResponse(
        institution_token=req.institution_token,
        count=len(results),
        results=results,
    )


@app.post(
    "/ml/what-if",
    response_model=WhatIfResponse,
    dependencies=[Depends(verify_service_key)],
)
async def what_if(req: WhatIfRequest) -> WhatIfResponse:
    return run_what_if_simulation(
        institution_token=req.institution_token,
        snapshot=req.snapshot,
        scenario=req.scenario,
        as_of=req.as_of,
    )


@app.get(
    "/ml/model-info",
    dependencies=[Depends(verify_service_key)],
)
async def get_model_info(institution_token: str = Query(..., min_length=1)) -> dict:
    inst_dir = settings.artifacts_dir / institution_token
    if not inst_dir.exists():
        return {
            "institution_token": institution_token,
            "status": "insufficient_data",
            "models": {},
            "history": {},
        }

    active: dict = {}
    history: dict = {}
    for task_dir in inst_dir.iterdir():
        if not task_dir.is_dir():
            continue
        latest_file = task_dir / "latest.json"
        if latest_file.exists():
            active[task_dir.name] = json.loads(latest_file.read_text(encoding="utf-8"))
        versions = []
        for ver_dir in sorted(task_dir.iterdir(), reverse=True):
            meta_file = ver_dir / "metadata.json"
            if ver_dir.is_dir() and meta_file.exists():
                versions.append(json.loads(meta_file.read_text(encoding="utf-8")))
        history[task_dir.name] = versions

    return {
        "institution_token": institution_token,
        "status": "ready" if active else "insufficient_data",
        "models": active,
        "history": history,
    }