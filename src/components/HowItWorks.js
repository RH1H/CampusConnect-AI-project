
import {
  Building2,
  GraduationCap,
  Users,
  BarChart3
} from "lucide-react";

function HowItWorks() {
  const steps = [
    {
      icon: Building2,
      title: "Institution Registers",
      description: "Schools create their institution account and manage users.",
    },
    {
      icon: GraduationCap,
      title: "Teachers Update",
      description: "Teachers record attendance, assignments and assessment results.",
    },
    {
      icon: BarChart3,
      title: "AI Analyzes",
      description: "AI identifies patterns and generates understandable progress insights.",
    },
    {
      icon: Users,
      title: "Parents Collaborate",
      description: "Parents connect with teachers and track improvement plans.",
    },
  ];

  return (
    <section id="how-it-works" className="py-24 bg-slate-50">
      <div className="max-w-7xl mx-auto px-6">

        <div className="text-center mb-16">
          <p className="text-blue-600 font-semibold">
            SIMPLE WORKFLOW
          </p>

          <h2 className="text-3xl md:text-4xl font-bold mt-3">
            How CampusConnect AI Works
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">

          {steps.map((step, index) => {
            const Icon = step.icon;

            return (
              <div key={index} className="text-center">
                <div className="relative mx-auto w-16 h-16 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                  <Icon size={30} />

                  <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-white text-blue-600 border border-blue-200 text-sm font-bold flex items-center justify-center">
                    {index + 1}
                  </span>
                </div>

                <h3 className="font-bold text-lg mt-6">
                  {step.title}
                </h3>

                <p className="text-slate-500 text-sm mt-3 leading-6">
                  {step.description}
                </p>
              </div>
            );
          })}

        </div>
      </div>
    </section>
  );
}

export default HowItWorks;
