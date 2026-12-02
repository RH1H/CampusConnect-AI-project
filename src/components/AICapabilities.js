import React from 'react';
import { Brain, Zap, Cpu, BarChart2 } from 'lucide-react';

function AICapabilities() {
  const capabilities = [
    {
      icon: Brain,
      title: 'Personalized Learning Paths',
      description: 'AI recommends next lessons based on performance and engagement.',
    },
    {
      icon: Zap,
      title: 'Real‑time Insights',
      description: 'Instant analytics on attendance, grades, and at‑risk students.',
    },
    {
      icon: Cpu,
      title: 'Automated Grading',
      description: 'AI assists teachers with quick, fair grading for assignments and quizzes.',
    },
    {
      icon: BarChart2,
      title: 'Predictive Alerts',
      description: 'Early warnings for academic issues, helping intervene before problems grow.',
    },
  ];

  return (
    <section id="ai-capabilities" className="py-24 bg-gray-50">
      <div className="max-w-6xl mx-auto px-6">
        <h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 mb-12">
          AI‑Powered Capabilities
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {capabilities.map((c, i) => (
            <div key={i} className="p-6 bg-white rounded-xl border border-slate-200 hover:shadow-xl transition">
              <c.icon size={32} className="text-blue-600 mb-4" />
              <h3 className="text-xl font-semibold text-slate-900 mb-2">{c.title}</h3>
              <p className="text-slate-600">{c.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default AICapabilities;
