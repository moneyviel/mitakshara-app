'use strict';
/* Lock-screen wisdom: legal quotes, maxims, facts and landmark cases from India and the world,
   shown while Mitakshara is locked. Each quote's words and source were checked against the original
   (the judgment, the Act, the speech or the book) in December 2026. Old texts are in public domain
   or quoted briefly with their source.
   k: q = quote, m = maxim, f = did you know, c = landmark case, d = on this day (d: 'MM-DD'). */
var WISDOM = [
  // ---- quotes: India ----
  { k: 'q', t: 'Satyameva Jayate. Truth alone triumphs.', by: 'Mundaka Upanishad', src: 'National motto of India' },
  { k: 'q', t: 'Yato Dharmastato Jayah. Where there is dharma, there is victory.', by: 'Mahabharata', src: 'Motto of the Supreme Court of India' },
  { k: 'q', t: 'Dharmo rakshati rakshitah. Dharma protects those who protect it.', by: 'Manusmriti 8.15', src: 'Sanskrit maxim' },
  { k: 'q', t: 'In the happiness of his subjects lies his happiness; in their welfare his welfare.', by: 'Kautilya', src: 'Arthashastra 1.19' },
  { k: 'q', t: 'I realized that the true function of a lawyer was to unite parties riven asunder.', by: 'Mahatma Gandhi', src: 'An Autobiography, or The Story of My Experiments with Truth' },
  { k: 'q', t: 'If we take care of the facts of a case, the law will take care of itself.', by: 'Mr Leonard, barrister, to young Gandhi', src: 'Recalled in Gandhi\u2019s Autobiography, Part II' },
  { k: 'q', t: 'There is a higher court than courts of justice and that is the court of conscience. It supersedes all other courts.', by: 'Mahatma Gandhi', src: 'The Law and the Lawyers, compiled by S. B. Kher' },
  { k: 'q', t: 'However good a Constitution may be, it is sure to turn out bad because those who are called to work it, happen to be a bad lot.', by: 'Dr B. R. Ambedkar', src: 'Constituent Assembly, 25 November 1949' },
  { k: 'q', t: 'Political democracy cannot last unless there lies at the base of it social democracy.', by: 'Dr B. R. Ambedkar', src: 'Constituent Assembly, 25 November 1949' },
  { k: 'q', t: 'The basic rule may perhaps be tersely put as bail, not jail.', by: 'Justice V. R. Krishna Iyer', src: 'State of Rajasthan v. Balchand, 1977' },
  // ---- quotes: the world ----
  { k: 'q', t: 'To no one will we sell, to no one deny or delay right or justice.', by: 'Magna Carta', src: 'Clause 40, sealed at Runnymede, 1215' },
  { k: 'q', t: 'It is of fundamental importance that justice should not only be done, but should manifestly and undoubtedly be seen to be done.', by: 'Lord Hewart CJ', src: 'R v Sussex Justices, ex parte McCarthy [1924] 1 KB 256' },
  { k: 'q', t: 'In this country, amid the clash of arms, the laws are not silent. They may be changed, but they speak the same language in war as in peace.', by: 'Lord Atkin', src: 'Dissent, Liversidge v Anderson, 1941' },
  { k: 'q', t: 'Discourage litigation. Persuade your neighbors to compromise whenever you can.', by: 'Abraham Lincoln', src: 'Notes for a Law Lecture, c. 1850' },
  { k: 'q', t: 'As a peacemaker the lawyer has a superior opportunity of being a good man. There will still be business enough.', by: 'Abraham Lincoln', src: 'Notes for a Law Lecture, c. 1850' },
  { k: 'q', t: 'Resolve to be honest at all events; and if in your own judgment you cannot be an honest lawyer, resolve to be honest without being a lawyer.', by: 'Abraham Lincoln', src: 'Notes for a Law Lecture, c. 1850' },
  { k: 'q', t: 'Injustice anywhere is a threat to justice everywhere.', by: 'Martin Luther King Jr.', src: 'Letter from Birmingham Jail, 1963' },
  { k: 'q', t: 'The life of the law has not been logic: it has been experience.', by: 'Oliver Wendell Holmes Jr.', src: 'The Common Law, 1881' },
  { k: 'q', t: 'Sunlight is said to be the best of disinfectants.', by: 'Louis D. Brandeis', src: 'Other People\u2019s Money, 1914' },
  { k: 'q', t: 'It is better that ten guilty persons escape, than that one innocent suffer.', by: 'William Blackstone', src: 'Commentaries on the Laws of England, 1769' },
  { k: 'q', t: 'Wherever law ends, tyranny begins.', by: 'John Locke', src: 'Second Treatise of Government, 1689' },
  { k: 'q', t: 'We are all slaves of the law, so that we may be free.', by: 'Cicero', src: 'Pro Cluentio, 66 BCE' },
  { k: 'q', t: 'Justice is the constant and perpetual wish to render to every one his due.', by: 'Justinian', src: 'Institutes, Book I, 533 CE' },
  { k: 'q', t: 'The law is reason unaffected by desire.', by: 'Aristotle', src: 'Politics, Book III (tr. Jowett)' },
  { k: 'q', t: 'There is no liberty, if the judiciary power be not separated from the legislative and executive.', by: 'Montesquieu', src: 'The Spirit of the Laws, 1748' },
  { k: 'q', t: 'Be you never so high, the law is above you.', by: 'Thomas Fuller', src: 'Quoted by Lord Denning (Court of Appeal), Gouriet v Union of Post Office Workers, 1977' },
  { k: 'q', t: 'Justice, though due to the accused, is due to the accuser also.', by: 'Justice Benjamin N. Cardozo', src: 'Snyder v. Massachusetts, 1934' },
  { k: 'q', t: 'A dissent in a court of last resort is an appeal to the brooding spirit of the law, to the intelligence of a future day.', by: 'Charles Evans Hughes', src: 'The Supreme Court of the United States, 1928' },
  { k: 'q', t: 'Justice, sir, is the great interest of man on earth.', by: 'Daniel Webster', src: 'On Mr Justice Story, 1845' },
  { k: 'q', t: 'The law, in its majestic equality, forbids rich and poor alike to sleep under bridges, to beg in the streets, and to steal bread.', by: 'Anatole France', src: 'Le Lys Rouge, 1894' },
  { k: 'q', t: 'To bring about the rule of righteousness in the land, to destroy the wicked and the evil-doers; so that the strong should not harm the weak.', by: 'Hammurabi', src: 'Prologue to the Code, c. 1754 BCE' },
  { k: 'q', t: 'All human beings are born free and equal in dignity and rights.', by: 'Universal Declaration of Human Rights', src: 'Article 1, 1948' },
  { k: 'q', t: 'Equal Justice Under Law.', by: 'Inscription', src: 'Above the entrance of the U.S. Supreme Court, 1935' },
  // ---- maxims ----
  { k: 'm', t: 'Audi alteram partem. Hear the other side.', by: 'Latin maxim', src: 'A pillar of natural justice' },
  { k: 'm', t: 'Nemo judex in causa sua. No one should be a judge in his own cause.', by: 'Latin maxim', src: 'The rule against bias' },
  { k: 'm', t: 'Vigilantibus, non dormientibus, aequitas subvenit. Equity helps the watchful, not those who sleep on their rights.', by: 'Latin maxim', src: 'The idea behind the law of limitation' },
  { k: 'm', t: 'Ubi jus, ibi remedium. Where there is a right, there is a remedy.', by: 'Latin maxim', src: 'Common law' },
  { k: 'm', t: 'Actus non facit reum nisi mens sit rea. The act does not make one guilty unless the mind is also guilty.', by: 'Latin maxim', src: 'Criminal law' },
  { k: 'm', t: 'Ignorantia juris non excusat. Ignorance of the law is no excuse.', by: 'Latin maxim', src: 'Roman law' },
  { k: 'm', t: 'Salus populi suprema lex esto. Let the welfare of the people be the supreme law.', by: 'Cicero', src: 'De Legibus' },
  { k: 'm', t: 'Pacta sunt servanda. Agreements must be kept.', by: 'Latin maxim', src: 'Law of contract and of treaties' },
  { k: 'm', t: 'Fiat justitia ruat caelum. Let justice be done, though the heavens fall.', by: 'Latin maxim', src: 'Cited by Lord Mansfield in R v Wilkes, 1768' },
  { k: 'm', t: 'Res judicata pro veritate accipitur. A matter decided is accepted as the truth.', by: 'Latin maxim', src: 'Behind section 11 of the Code of Civil Procedure' },
  { k: 'm', t: 'Volenti non fit injuria. No wrong is done to one who consents.', by: 'Latin maxim', src: 'Law of torts' },
  { k: 'm', t: 'Qui facit per alium facit per se. He who acts through another acts himself.', by: 'Latin maxim', src: 'Law of agency' },
  { k: 'm', t: 'Delegatus non potest delegare. One to whom power is delegated cannot delegate it again.', by: 'Latin maxim', src: 'Administrative law' },
  { k: 'm', t: 'Ex turpi causa non oritur actio. No action arises from a wrongful cause.', by: 'Latin maxim', src: 'Contract and tort' },
  { k: 'm', t: 'Lex non cogit ad impossibilia. The law does not compel the impossible.', by: 'Latin maxim', src: 'Common law' },
  { k: 'm', t: 'Nemo debet bis vexari pro una et eadem causa. No one should be troubled twice for the same cause.', by: 'Latin maxim', src: 'Echoed in Article 20(2) of the Constitution of India' },
  { k: 'm', t: 'Habeas corpus. You shall have the body.', by: 'Latin writ', src: 'The great writ of liberty; Article 32 and 226 in India' },
  // ---- did you know: the world ----
  { k: 'f', t: 'The oldest law code known today is the Code of Ur-Nammu, written in Sumerian around 2100\u20132050 BCE, about three centuries before Hammurabi.', by: 'Did you know', src: 'Mesopotamia' },
  { k: 'f', t: 'Hammurabi\u2019s Code of 282 laws was carved on a basalt stele around 1754 BCE. Found at Susa in 1901, it stands today in the Louvre, Paris.', by: 'Did you know', src: 'Babylon' },
  { k: 'f', t: 'Rome\u2019s Twelve Tables, put up in the Forum around 450 BCE, were learnt by heart by Roman schoolchildren for centuries.', by: 'Did you know', src: 'Ancient Rome' },
  { k: 'f', t: 'Of Magna Carta\u2019s 63 clauses of 1215, only parts of four survive in the law of England and Wales today, as three clauses of the 1297 statute.', by: 'Did you know', src: 'England' },
  { k: 'f', t: 'Iceland\u2019s Althing, founded in 930 CE, is one of the oldest parliaments in the world still in existence.', by: 'Did you know', src: 'Iceland' },
  { k: 'f', t: 'Napoleon\u2019s Civil Code of 1804 became the model for the civil law of much of Europe, Latin America and beyond.', by: 'Did you know', src: 'France' },
  { k: 'f', t: 'England\u2019s Habeas Corpus Act of 1679 made the old writ a firm shield against unlawful detention; India\u2019s Constitution carries the writ in Articles 32 and 226.', by: 'Did you know', src: 'England and India' },
  { k: 'f', t: 'The International Court of Justice has 15 judges and sits in the Peace Palace at The Hague, opened in 1913.', by: 'Did you know', src: 'The Netherlands' },
  { k: 'f', t: 'The Nuremberg trials of 1945\u201346 made clear that individuals, not only states, answer for crimes under international law.', by: 'Did you know', src: 'Germany' },
  { k: 'f', t: 'A Scottish snail in a bottle of ginger beer gave the world the modern law of negligence: Donoghue v Stevenson, 1932.', by: 'Did you know', src: 'Scotland' },
  { k: 'f', t: 'Marbury v. Madison (1803) established that courts may strike down laws that conflict with the Constitution: judicial review.', by: 'Did you know', src: 'United States' },
  // ---- did you know: India ----
  { k: 'f', t: 'Mitakshara is the commentary by Vijnaneshwara on the Yajnavalkya Smriti, written at the Chalukya court of Kalyani around the 11th\u201312th century. It shaped Hindu law of family property across most of India.', by: 'Did you know', src: 'The name of this app' },
  { k: 'f', t: 'Under Mitakshara, a son had a share in ancestral property by birth. Since the 2005 amendment to the Hindu Succession Act, daughters are coparceners by birth too.', by: 'Did you know', src: 'Vineeta Sharma v. Rakesh Sharma, 2020' },
  { k: 'f', t: 'India\u2019s Constitution is the longest written constitution of any country. Its original was handwritten in flowing italic by Prem Behari Narain Raizada, and illuminated by Nandalal Bose\u2019s team from Santiniketan.', by: 'Did you know', src: 'India' },
  { k: 'f', t: 'The original handwritten Constitution of India, in English and Hindi, is kept in a special gas-filled case in the Library of Parliament.', by: 'Did you know', src: 'New Delhi' },
  { k: 'f', t: 'The Calcutta High Court, set up in 1862, is the oldest High Court in India.', by: 'Did you know', src: 'Kolkata' },
  { k: 'f', t: 'Kesavananda Bharati (1973) was heard by 13 judges, the largest bench in the Supreme Court\u2019s history, and gave India the basic structure doctrine, by 7 to 6.', by: 'Did you know', src: 'Supreme Court of India' },
  { k: 'f', t: 'A Lok Adalat award is a decree of a civil court, final and binding, with no appeal; and court fee already paid is refunded when a case settles there.', by: 'Did you know', src: 'Legal Services Authorities Act, 1987, section 21' },
  { k: 'f', t: 'Article 39A, added in 1976, asks the State to provide free legal aid so that no citizen is denied justice for want of money.', by: 'Did you know', src: 'Constitution of India' },
  { k: 'f', t: 'Cornelia Sorabji was the first woman to study law at Oxford (1889) and became India\u2019s first woman advocate.', by: 'Did you know', src: 'Women in law' },
  { k: 'f', t: 'Anna Chandy became India\u2019s first woman judge in 1937; in 1959 she became one of the first women High Court judges in the world.', by: 'Did you know', src: 'Women in law' },
  { k: 'f', t: 'Justice M. Fathima Beevi became the first woman judge of the Supreme Court of India on 6 October 1989. "I opened a closed door," she said.', by: 'Did you know', src: 'Women in law' },
  { k: 'f', t: 'From 1 July 2024 the Bharatiya Nyaya Sanhita, Bharatiya Nagarik Suraksha Sanhita and Bharatiya Sakshya Adhiniyam replaced the IPC, the CrPC and the Evidence Act.', by: 'Did you know', src: 'India' },
  { k: 'f', t: 'Vakalatnama comes from the Arabic-Persian "wakalat", agency: the paper that lets an advocate act for a client.', by: 'Did you know', src: 'Words of the court' },
  { k: 'f', t: 'Gandhi spent about twenty years in legal practice, mostly in South Africa, and wrote that a large part of that time went in bringing about private compromises.', by: 'Did you know', src: 'An Autobiography' },
  { k: 'f', t: 'Dr Ambedkar enrolled as an advocate of the Bombay High Court in 1923, a quarter century before he chaired the Drafting Committee.', by: 'Did you know', src: 'Bombay High Court; Supreme Court centenary exhibition, 2023' },
  // ---- landmark cases ----
  { k: 'c', t: 'Maneka Gandhi v. Union of India (1978): any procedure that takes away life or liberty must be right, just and fair, not arbitrary.', by: 'Landmark judgment', src: 'Article 21' },
  { k: 'c', t: 'K. S. Puttaswamy v. Union of India (2017): nine judges held that privacy is a fundamental right.', by: 'Landmark judgment', src: 'Article 21' },
  { k: 'c', t: 'Vishaka v. State of Rajasthan (1997): the Supreme Court laid down guidelines against sexual harassment at the workplace, later the POSH Act, 2013.', by: 'Landmark judgment', src: 'Rajasthan' },
  { k: 'c', t: 'Hussainara Khatoon v. State of Bihar (1979): speedy trial is part of the right to life, and thousands of undertrials were freed.', by: 'Landmark judgment', src: 'Article 21' },
  { k: 'c', t: 'Indra Sawhney v. Union of India (1992): reservations held valid, generally capped at 50 per cent.', by: 'Landmark judgment', src: 'Article 16' },
  { k: 'c', t: 'S. R. Bommai v. Union of India (1994): the President\u2019s rule under Article 356 is open to judicial review; secularism is part of the basic structure.', by: 'Landmark judgment', src: 'Federalism' },
  { k: 'c', t: 'Brown v. Board of Education (1954): the U.S. Supreme Court held that separate schools for Black and white children are inherently unequal.', by: 'Landmark judgment', src: 'United States' },
  // ---- on this day ----
  { k: 'd', d: '01-26', t: 'On this day in 1950 the Constitution of India came into force and India became a Republic.', by: 'On this day', src: '26 January 1950' },
  { k: 'd', d: '01-28', t: 'On this day in 1950 the Supreme Court of India first sat, two days after the Republic was born.', by: 'On this day', src: '28 January 1950' },
  { k: 'd', d: '11-26', t: 'Constitution Day. On this day in 1949 the Constituent Assembly adopted the Constitution of India.', by: 'On this day', src: '26 November 1949' },
  { k: 'd', d: '06-15', t: 'On this day in 1215 King John sealed Magna Carta at Runnymede.', by: 'On this day', src: '15 June 1215' },
  { k: 'd', d: '12-10', t: 'Human Rights Day. On this day in 1948 the UN adopted the Universal Declaration of Human Rights.', by: 'On this day', src: '10 December 1948' },
  { k: 'd', d: '04-24', t: 'On this day in 1973 the Supreme Court decided Kesavananda Bharati, the basic structure case.', by: 'On this day', src: '24 April 1973' },
  { k: 'd', d: '07-01', t: 'On this day in 2024 the three new criminal laws came into force across India.', by: 'On this day', src: '1 July 2024' },
  { k: 'd', d: '08-24', t: 'On this day in 2017 nine judges declared privacy a fundamental right in Puttaswamy.', by: 'On this day', src: '24 August 2017' },
  { k: 'd', d: '10-06', t: 'On this day in 1989 Justice M. Fathima Beevi became the first woman judge of the Supreme Court of India.', by: 'On this day', src: '6 October 1989' },
  { k: 'd', d: '11-09', t: 'National Legal Services Day, marking the day the Legal Services Authorities Act came into force in 1995.', by: 'On this day', src: '9 November' },
  { k: 'd', d: '12-03', t: 'Advocates\u2019 Day in India, on the birth anniversary of Dr Rajendra Prasad, himself an advocate and the first President of India.', by: 'On this day', src: '3 December' },
  { k: 'd', d: '04-14', t: 'Ambedkar Jayanti: the birth anniversary of Dr B. R. Ambedkar, chairman of the Drafting Committee of the Constitution.', by: 'On this day', src: '14 April 1891' },
  { k: 'd', d: '10-02', t: 'Gandhi Jayanti. Mahatma Gandhi, a barrister of the Inner Temple, practised law for some twenty years before he led the freedom movement.', by: 'On this day', src: '2 October 1869' },
  { k: 'd', d: '09-09', t: 'On this day in 2005 the Hindu Succession (Amendment) Act came into force, making daughters coparceners by birth.', by: 'On this day', src: '9 September 2005' },
];
const WISDOM_KIND = { q: 'Words of the law', w: 'Words to live by', m: 'Legal maxim', f: 'Did you know?', c: 'Landmark judgment', d: 'On this day' };
/* the large checked library (wisdom-data.js) is added to the hand-picked list above, without repeats */
(() => { if (typeof WISDOM_MORE === 'undefined') return; const seen = new Set(WISDOM.map(w => w.t.toLowerCase().replace(/[^a-z0-9]/g, '')));
  for (const w of WISDOM_MORE) { const k = w.t.toLowerCase().replace(/[^a-z0-9]/g, ''); if (!seen.has(k)) { seen.add(k); WISDOM.push(w); } } })();

/* the panel shown on the sign-in screen while Mitakshara is locked */
function wisdomPanel(holder) {
  const now = new Date(), md = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const today = WISDOM.filter(w => w.k === 'd' && w.d === md), rest = WISDOM.filter(w => w.k !== 'd');
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  const list = [...today, ...rest]; let i = 0, timer = null;
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  holder.innerHTML = `<div class="wz-top"><div class="wz-mark">${MARK_SVG}</div><div><div class="wz-name">Mitakshara</div><div class="wz-by-zv">by <b>ZyroViel</b></div><div class="wz-hi">मिताक्षरा</div></div></div>
    <div class="wz-card" aria-live="polite"><div class="wz-kind"></div><blockquote class="wz-text"></blockquote><div class="wz-by"></div><div class="wz-src"></div></div>
    <div class="wz-nav"><button type="button" class="wz-btn" data-wz="-1" aria-label="Previous">&#8249;</button><span class="wz-count"></span><button type="button" class="wz-btn" data-wz="1" aria-label="Next">&#8250;</button></div>
    <div class="wz-foot">Mitakshara by ZyroViel \u00B7 locked to keep your clients' files private. \u00A9 2026 ZyroViel. All rights reserved.</div>`;
  const card = holder.querySelector('.wz-card');
  const draw = () => {
    const w = list[i];
    card.classList.remove('wz-in'); void card.offsetWidth; if (!still) card.classList.add('wz-in');
    holder.querySelector('.wz-kind').textContent = WISDOM_KIND[w.k];
    holder.querySelector('.wz-text').textContent = (w.k === 'q' || w.k === 'w') ? `\u201C${w.t}\u201D` : w.t;
    holder.querySelector('.wz-text').className = 'wz-text' + (w.t.length > 150 ? ' long' : '');
    holder.querySelector('.wz-by').textContent = w.k === 'q' || w.k === 'w' || w.k === 'm' ? `\u2014 ${w.by}` : '';
    holder.querySelector('.wz-src').textContent = w.src || '';
    holder.querySelector('.wz-count').textContent = `${(i + 1).toLocaleString("en-IN")} of ${list.length.toLocaleString("en-IN")}`;
  };
  const go = d => { i = (i + d + list.length) % list.length; draw(); };
  const start = () => { clearInterval(timer); if (!still) timer = setInterval(() => { if (!document.body.contains(holder)) return clearInterval(timer); go(1); }, 14000); };
  holder.querySelectorAll('[data-wz]').forEach(b => b.onclick = () => { go(+b.dataset.wz); start(); });
  holder.onmouseenter = () => clearInterval(timer); holder.onmouseleave = start;
  draw(); start();
}

/* the sign-in screen after a lock shows the wisdom panel in place of the usual welcome text */
(() => {
  const prev = loginView;
  loginView = function (msg) {
    const r = prev.apply(this, arguments);
    const b = document.querySelector('.entry .brand'); if (b) { b.classList.add('wz'); wisdomPanel(b); }
    return r;
  };
})();
