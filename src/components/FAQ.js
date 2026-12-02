import React from 'react';

function FAQ() {
  const faqs = [
    {
      question: 'How does CampusConnect AI improve student outcomes?',
      answer: 'Our AI analyzes attendance, assignments and assessment data to provide actionable insights and personalized recommendations for both students and teachers.',
    },
    {
      question: 'Can parents view their child’s progress?',
      answer: 'Yes, parents have a dedicated portal where they can monitor attendance, grades, assignments and receive AI‑generated progress summaries.',
    },
    {
      question: 'Is my data secure?',
      answer: 'All data is stored in a secured MongoDB instance with JWT‑based authentication and role‑based access control.',
    },
  ];

  return (
    <section id="faq" className="py-24 bg-white">
      <div className="max-w-5xl mx-auto px-6">
        <h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 mb-12">Frequently Asked Questions</h2>
        <div className="grid gap-6">
          {faqs.map((item, idx) => (
            <details key={idx} className="border rounded-lg p-4">
              <summary className="font-medium cursor-pointer">{item.question}</summary>
              <p className="mt-2 text-slate-600">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export default FAQ;
