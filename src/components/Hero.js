
import {
  ArrowRight,
  PlayCircle,
  Sparkles,
  CheckCircle2
} from "lucide-react";

function Hero() {
  return (
    <section id="home" className="bg-gradient-to-b from-blue-50 via-white to-white">
      <div className="max-w-7xl mx-auto px-6 py-20 lg:py-28">

        <div className="grid lg:grid-cols-2 gap-16 items-center">

          {/* Hero Content */}
          <div>
            <div className="inline-flex items-center gap-2 bg-blue-100 text-blue-700 px-4 py-2 rounded-full text-sm font-medium mb-6">
              <Sparkles size={16} />
              Smarter Education. Stronger Connections.
            </div>

            <h1 className="text-4xl md:text-6xl font-bold leading-tight text-slate-900">
              Every Student's Progress.
              <span className="text-blue-600">
                {" "}Every Parent's Peace of Mind.
              </span>
            </h1>

            <p className="mt-6 text-lg text-slate-600 leading-8 max-w-xl">
              Connect parents, teachers and students through one
              intelligent platform. Track progress, identify learning
              challenges and build better futures together.
            </p>

            <div className="flex flex-wrap gap-4 mt-8">
              <a
                href="/student/login"
                className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-blue-700 transition"
              >
                Get Started
                <ArrowRight size={18} />
              </a>

              <a
                href="#how-it-works"
                className="flex items-center gap-2 border border-slate-300 px-6 py-3 rounded-xl font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                <PlayCircle size={19} />
                How It Works
              </a>
            </div>

            <div className="flex flex-wrap gap-5 mt-8 text-sm text-slate-500">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="text-green-500" size={17} />
                Easy Communication
              </span>

              <span className="flex items-center gap-2">
                <CheckCircle2 className="text-green-500" size={17} />
                AI-Powered Insights
              </span>
            </div>
          </div>

          {/* Dashboard Preview */}
          <div className="relative">

            <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 p-6">

              <div className="flex justify-between items-center mb-7">
                <div>
                  <p className="text-sm text-slate-500">
                    Student Dashboard
                  </p>
                  <h3 className="text-xl font-bold text-slate-900">
                    Welcome Back!
                  </h3>
                </div>

                <div className="bg-blue-100 text-blue-700 p-3 rounded-xl">
                  <Sparkles />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">

                <div className="bg-blue-50 p-5 rounded-xl">
                  <p className="text-sm text-slate-500">Attendance</p>
                  <h2 className="text-3xl font-bold text-blue-600 mt-2">
                    92%
                  </h2>
                  <p className="text-xs text-green-600 mt-2">
                    Good attendance
                  </p>
                </div>

                <div className="bg-purple-50 p-5 rounded-xl">
                  <p className="text-sm text-slate-500">
                    Average Score
                  </p>
                  <h2 className="text-3xl font-bold text-purple-600 mt-2">
                    85%
                  </h2>
                  <p className="text-xs text-green-600 mt-2">
                    Strong performance
                  </p>
                </div>

              </div>

              <div className="mt-6 bg-slate-50 p-5 rounded-xl">
                <div className="flex justify-between mb-3">
                  <h4 className="font-semibold">AI Progress Insight</h4>
                  <Sparkles className="text-blue-600" size={19} />
                </div>

                <p className="text-sm text-slate-600 leading-6">
                  Great progress in Science! Mathematics may need
                  additional attention based on recent assessments.
                </p>

                <div className="mt-4 bg-white p-3 rounded-lg border border-slate-100">
                  <p className="text-sm font-medium text-blue-600">
                    Recommended Action
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Schedule additional Mathematics practice.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex justify-between text-xs text-slate-400">
                <span>CampusConnect AI</span>
                <span>Sample Dashboard</span>
              </div>

            </div>

            <div className="absolute -z-10 -top-6 -right-6 w-40 h-40 bg-blue-200 rounded-full blur-3xl opacity-60" />
            <div className="absolute -z-10 -bottom-6 -left-6 w-40 h-40 bg-purple-200 rounded-full blur-3xl opacity-60" />

          </div>

        </div>
      </div>
    </section>
  );
}

export default Hero;
