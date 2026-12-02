
const Institution = require("../models/Institution");

const createInstitution = async (req, res) => {
  try {
    const {
      institutionCode,
      institutionName,
      institutionType,
      email,
      phone,
      address,
      city,
      state,
    } = req.body;

    if (!institutionCode || !institutionName) {
      return res.status(400).json({
        success: false,
        message: "Institution code and institution name are required",
      });
    }

    const existingInstitution = await Institution.findOne({
      institutionCode: institutionCode.trim().toUpperCase(),
    });

    if (existingInstitution) {
      return res.status(409).json({
        success: false,
        message: "Institution code already exists",
      });
    }

    const institution = await Institution.create({
      institutionCode,
      institutionName,
      institutionType,
      email,
      phone,
      address,
      city,
      state,
    });

    return res.status(201).json({
      success: true,
      message: "Institution created successfully",
      institution,
    });
  } catch (error) {
    console.error("Create institution error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Institution code already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create institution",
    });
  }
};

const getActiveInstitutions = async (req, res) => {
  try {
    const institutions = await Institution.find({
      status: "Active",
    })
      .select(
        "institutionCode institutionName institutionType city state"
      )
      .sort({ institutionName: 1 });

    return res.status(200).json({
      success: true,
      total: institutions.length,
      institutions,
    });
  } catch (error) {
    console.error("Get institutions error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve institutions",
    });
  }
};

module.exports = {
  createInstitution,
  getActiveInstitutions,
};
