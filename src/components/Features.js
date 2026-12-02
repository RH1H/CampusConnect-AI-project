
import {
  BrainCircuit,
  CalendarCheck,
  BookOpen,
  Bell,
  MessageSquare,
  Target
} from "lucide-react";

function Features() {
  const features = [
    {
      icon: BrainCircuit,
      title: "AI-Powered Insights",
      description:
        "Identify academic trends and understand student performance through intelligent analysis.",
      color: "bg-blue-100 text-blue-600",
    },
    {
      icon: CalendarCheck,
      title: "Attendance Tracking",
      description:
        "Monitor daily attendance and receive alerts about repeated absences.",
      color: "bg-green-100 text-green-600",
    },
    {
      icon: BookOpen,
      title: "Assignment Management",
      description:
        "Track assignments, submission deadlines and pending student work.",
      color: "bg-purple-100 text-purple-600",
    },
    {
      icon: Bell,
      title: "Smart Notifications",
      description:
        "Keep parents informed about important academic updates and activities.",
      color: "bg-orange-100 text-orange-600",
    },
    {
      icon: MessageSquare,
      title: "Parent-Teacher Connect",
      description:
        "Simplify communication and schedule meetings with teachers.",
      color: "bg-pink-100 text-pink-600",
    },
    {
      icon: Target,
      title: "Improvement Plans",
      description:
        "Create shared goals and track student improvement collaboratively.",
      color: "bg-cyan-100 text-cyan-600",
    },
  ];

  return (
    <section id="features" className="py-24 bg-white scroll-mt-24">
      <div className="max-w-7xl mx-auto px-6">

        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-blue-600 font-semibold">
            OUR FEATURES
          </p>

          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mt-3">
            Everything Your School Needs in One Place
          </h2>

          <p className="text-slate-500 mt-4 leading-7">
            Powerful tools designed to bring parents, teachers and
            students together.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">

          {features.map((feature, index) => {
            const Icon = feature.icon;

            return (
              <div
                key={index}
                className="p-7 border border-slate-200 rounded-2xl hover:shadow-xl hover:-translate-y-1 transition duration-300"
              >
                <div className={`${feature.color} w-14 h-14 rounded-xl flex items-center justify-center`}>
                  <Icon size={27} />
                </div>

                <h3 className="text-xl font-bold text-slate-900 mt-6">
                  {feature.title}
                </h3>

                <p className="text-slate-500 mt-3 leading-7">
                  {feature.description}
                </p>
              </div>
            );
          })}

        </div>
      </div>
    </section>
  );
}

export default Features;
