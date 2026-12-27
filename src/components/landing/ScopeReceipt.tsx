const ENTRIES = [
  { date: '4 Jan', text: 'Homepage fixes', hours: '6 h' },
  { date: '11 Jan', text: 'Contact form rebuild', hours: '8 h' },
  { date: '19 Jan', text: 'New pricing page', hours: '7.5 h' },
  { date: '19 Jan', text: 'Client approved extra time', hours: '1.5 h' },
];

const QUESTIONS = [
  {
    q: 'What is a scope receipt?',
    a: 'A monthly summary of your retainer work: dated entries, the hours included and used, and any extra time your client agreed to. You copy it and send it. It is your record, not a signed document.',
  },
  {
    q: 'What counts as scope creep on a retainer?',
    a: 'Work beyond the hours or deliverables you agreed for the month, done without agreeing how it will be paid for.',
  },
  {
    q: 'Is there a free plan?',
    a: 'Yes. Scope receipts are part of Pro, and every new account gets 7 days of Pro without a card.',
  },
];

export function ScopeReceipt() {
  return (
    <section id="receipt" className="relative z-30 border-t border-white/10 bg-[#0C0C0E] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 grid gap-12 lg:grid-cols-2 lg:items-center">
        <div className="space-y-5 max-w-md">
          <h2 className="font-display text-4xl sm:text-5xl font-medium tracking-[-0.035em] leading-[1.02]">
            Send a receipt, not an argument.
          </h2>
          <p className="text-base sm:text-lg text-[#9B9992] leading-relaxed">
            With Pro, turn the month into a scope receipt your client can read in a minute.
          </p>
        </div>

        <figure className="bg-[#F2EFE9] text-[#0C0C0E] p-6 sm:p-9 lg:-rotate-1">
          <figcaption className="font-display text-xl font-medium">Scope receipt, example client</figcaption>
          <ul className="mt-5 border-t border-dashed border-black/30">
            {ENTRIES.map((e) => (
              <li key={e.text} className="flex gap-4 py-3 border-b border-dashed border-black/30 text-sm">
                <span className="w-14 shrink-0 text-black/60">{e.date}</span>
                <span className="flex-1">{e.text}</span>
                <span className="tabular-nums">{e.hours}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-5 grid grid-cols-3 gap-4 tabular-nums">
            {[['Included', '20 h'], ['Used', '21.5 h'], ['Approved extra', '1.5 h']].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-black/60">{k}</dt>
                <dd className="font-display text-2xl font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </figure>
      </div>

      <div className="mx-auto max-w-3xl px-5 sm:px-8 mt-24 space-y-8">
        {QUESTIONS.map((item) => (
          <div key={item.q} className="space-y-2">
            <h3 className="font-display text-xl font-medium">{item.q}</h3>
            <p className="text-[#9B9992] leading-relaxed">{item.a}</p>
          </div>
        ))}
        <p className="text-sm">
          <a className="underline underline-offset-4" href="/guides/retainer-scope-creep.html">How to handle scope creep on a retainer</a>
          {' and '}
          <a className="underline underline-offset-4" href="/guides/over-scope-email-templates.html">messages to send when you go over</a>
        </p>
      </div>
    </section>
  );
}
