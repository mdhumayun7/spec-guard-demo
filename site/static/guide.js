// "Site guide": one page that says what is on the site, where it is, what can be tried and what should happen then,
// which part does what and who made it, and how far each kind of content can be trusted.
// Every link of this page is opened, and every "you should see" is checked, by deploy/check_guide.py.

const KEY = "sg-guide";
/** Kinds of content, from what may be quoted to what may not. */
export const KINDS = {
  arch: ["Archived run", "Answers the systems gave in the registered experiments, read from the stored files.", "Yes. Every score of the work comes from these."],
  rule: ["Computed now", "The rules of the system, run in your browser on archived model outputs. They were compared with the archived runs and give the same answers.", "The rule, yes. The score is the archived one."],
  rec: ["Recorded live run", "The live service answered these questions once on a GPU, and the answers were stored unchanged.", "As an example. They are not part of any score."],
  what: ["What if", "Something was changed by you: a box, a limit, the wording, the program, or the picture.", "No. It shows how the system behaves, not how good it is."],
  text: ["To read", "Explanations, people, sources and files.", "With its source."]
};
const USES = [["all", "Everything"], ["try", "Try it"], ["see", "Watch"], ["num", "Numbers"], ["learn", "Understand"], ["take", "Take away"]];
const P26 = "row=test:ordinal:00026%23P4", CAB = "row=refcoco_testB:2";
/** The map: page, then what is on it. [title, what it is, link, kind, uses] */
export const MAP = [
  { v: "overview", t: "Overview", d: "The work on one screen.", items: [
    ["One question, start to end", "A sentence, the program and the answers of three systems.", "overview?at=ov-demo", "arch", "learn"],
    ["The architecture, running", "Both figures of the dissertation with a test question passing through.", "overview?at=ov-run", "rule", "see learn"],
    ["Where it leads, and where it does not", "The main comparison with a vision-language model.", "overview?at=ov-leads", "arch", "num"]] },
  { v: "how", t: "How it works", d: "The two systems, block by block.", items: [
    ["Simulator, A. Decidable router", "Counting questions through seven blocks. Change the wording or the detector’s threshold.", "how?sys=router", "rule", "try learn"],
    ["Simulator, B. Spec-Guard", "Questions about one object through nine blocks. Break the program and see the check react.", "how?sys=guard", "rule", "try learn"],
    ["Side by side", "One question answered by every system, prompt and code model.", "how?sys=guard&view=cmp", "arch", "try num"],
    ["Whole test set", "How many questions take each arrow of the figure, and where they end.", "how?sys=guard&view=all", "arch", "num try"],
    ["Three videos", "Both systems in short, and each one in full, with Hindi subtitles.", "how?at=films", "arch", "see"],
    ["Every block", "What goes in, what comes out and which file holds the code.", "how?at=parts", "text", "learn"],
    ["Glossary", "The words and symbols of the site in plain language.", "how?at=words", "text", "learn"]] },
  { v: "live", t: "Live demo", d: "The place to try things yourself.", items: [
    ["Recorded runs", "Real answers of the live service on a few pictures.", "live?at=run-q", "rec", "try"],
    ["Playground", "Move objects and watch rows, count, program and answer change.", "live?at=play", "what", "try learn"],
    ["Playground, what if", "Turn the camera, change the limit of the rule, and test how steady an answer is.", "live?at=play&do=p0&tab=if", "what", "try learn"],
    ["Challenges", "Four small tasks that show where the row rule breaks.", "live?at=play&do=1", "what", "try"],
    ["Guess the answer", "Say which object the program will choose, before it does.", "live?at=play&do=guess", "what", "try"],
    ["A picture of your own", "Count things in your photo with a small detector in the browser.", "live?at=photo", "what", "try"],
    ["You against the systems", "Draw the box on five test pictures, then compare.", "live?at=challenge", "arch", "try"]] },
  { v: "explorer", t: "Explorer", d: "Every question of the test runs.", items: [
    ["OpenRef questions", "Search and filter counting, every-match and one-object questions, with program and answers.", "explorer", "arch", "try num"],
    ["RefCOCO family", "The same for RefCOCO, RefCOCO+ and RefCOCOg.", "explorer?ds=refcoco", "arch", "try num"],
    ["One question in five wordings", "Which wording each system gets right.", `explorer?${P26}`, "arch", "try learn"]] },
  { v: "findings", t: "Findings", d: "What came out, the weak points included.", items: [
    ["Saying “nothing here”", "Sentences that match nothing in the picture.", "findings?at=fx-g", "arch", "num"],
    ["One among look-alikes", "The hardest single-object set, where the work is behind.", "findings?at=fx-adv", "arch", "num"],
    ["Where it goes wrong", "Every wrong answer, sorted by what went wrong.", "findings?at=fx-fail", "arch", "num try"],
    ["What the checks accept", "How much more often an accepted program is right.", "findings?at=fx-sel", "arch", "num"],
    ["What it costs", "Seconds per question on the same rows.", "findings?at=fx-cost", "arch", "num"],
    ["The closest published systems", "ViperGPT, PropTest and VIRO beside this work.", "findings?at=fx-rel", "text", "learn num"],
    ["Registered hypotheses", "What was predicted before the runs, and what turned out false.", "findings?at=fx-hyp", "arch", "num"],
    ["What this work does not show", "The limits, stated plainly.", "findings?at=fx-lim", "text", "learn"],
    ["Figures of the dissertation", "Every figure, to view and download.", "findings?at=fx-figs", "arch", "take"]] },
  { v: "results", t: "Results", d: "All tables, each number with its file.", items: [
    ["Best result of every model", "One table for all models and test sets.", "results?at=res-best", "arch", "num"],
    ["OpenRef", "Scores by kind of question.", "results?at=res-or", "arch", "num"],
    ["Differences with intervals", "Paired differences and their 95% intervals.", "results?at=res-diff", "arch", "num"],
    ["Published numbers", "What other 2026 papers report.", "results?at=res-pub", "text", "num learn"],
    ["RefCOCO family", "What each check adds, and every cell.", "results?at=res-rc", "arch", "num"],
    ["Controls", "The published accuracies, computed again from the stored answers.", "results?at=res-ctl", "arch", "num"]] },
  { v: "models", t: "Models", d: "Who does which job.", items: [
    ["Every model used", "Its job, its version and its best archived result.", "models", "arch", "learn num"]] },
  { v: "about", t: "About", d: "People, data, files and answers.", items: [
    ["People", "The researcher and the supervisor.", "about?at=people", "text", "learn"],
    ["The work in short", "Question, approach, findings and limits on one screen.", "about?at=short", "text", "learn"],
    ["Test sets", "Where each set comes from and what it asks.", "about?at=data", "text", "learn"],
    ["Downloads", "Both architecture figures and the videos.", "about?at=files", "text", "take"],
    ["For a talk or an exam", "Handout, QR code, and a copy that works without internet.", "about?at=kit", "text", "take"],
    ["Cite this work", "The entry to copy, with the version of this site.", "about?at=cite", "text", "take"],
    ["Questions and answers", "Short answers to common questions.", "about?at=faq", "text", "learn"],
    ["Technical details", "Version, privacy and archived files.", "about?at=tech", "text", "learn"]] }
];
/** Things to test. Each says what to do and what should happen. */
export const TESTS = [
  ["A. Decidable router", [
    { id: "a1", t: "Follow one counting question", do: "Press “Run the simulation”.", see: "Block 4, the decidable check, says yes. Ordinary code writes the program, and the fifth peach of the sixth column gets the box.", go: `how?sys=router&${P26}`, k: "rule" },
    { id: "a2", t: "Make the detector stricter", do: "The threshold in this link is 0.94 instead of 0.40. Open the last blocks.", see: "Only three peaches are left in that column. The router returns nothing instead of guessing.", go: `how?sys=router&${P26}&tau=0.94`, k: "what" },
    { id: "a3", t: "Ask the same thing in other words", do: "Compare the five wordings of one question.", see: "The same peach is asked for five times, with a score for every system and wording.", go: `explorer?${P26}`, k: "arch" },
    { id: "a4", t: "Replay a question the check refuses", do: "In the list of recorded runs, press “bus”.", see: "The decidable check says no, a language model writes the program, and two boxes come back.", go: "live?at=run-q", k: "rec" }]],
  ["B. Spec-Guard", [
    { id: "b1", t: "Break the program", do: "This link removes a bracket from the program. Press “Run the simulation”.", see: "Block 5, the static check, stops it before it runs. The detector answers in its place, block 9.", go: `how?sys=guard&${CAB}&fault=paren`, k: "what" },
    { id: "b2", t: "Compare every system on one question", do: "Read the four cards.", see: "The program alone is wrong. Its property test fails, so Spec-Guard returns the detector’s box, which is right.", go: `how?sys=guard&${CAB}&view=cmp`, k: "arch" },
    { id: "b3", t: "Look at the whole test set", do: "Press “Open one” beside any outcome.", see: "The simulator opens a real question that ended this way, the wrong ones included.", go: "how?sys=guard&view=all", k: "arch" }]],
  ["Playground and games", [
    { id: "p1", t: "Run a program line by line", do: "Press “Run it line by line”.", see: "One line after the other lights up, and the picture shows what it did: find, rows, count, answer.", go: "live?at=play&do=balls&tab=prog", k: "what" },
    { id: "p2", t: "Turn the camera over the crate", do: "Move the slider “Turn the camera by” to 7°.", see: "The answer holds up to 6°. At 7° the columns run into each other, only five are left, and nothing is returned.", go: "live?at=play&do=p0&tab=if", k: "what" },
    { id: "p3", t: "Find every question for one object", do: "Press any ball, then choose one of the questions in the list.", see: "Every question in the list leads to the ball you pressed.", go: "live?at=play&do=balls&tab=one", k: "what" },
    { id: "p4", t: "Change the answer with a tiny move", do: "Solve challenge 4.", see: "A move of about 0.20 of a ball is enough. This is a weakness of the row rule.", go: "live?at=play&do=4", k: "what" },
    { id: "p5", t: "Guess before the program", do: "Press the ball you expect.", see: "While the rows are even you will agree with the program. Later it can see more rows than you do.", go: "live?at=play&do=guess", k: "what" },
    { id: "p6", t: "Count in a picture", do: "Press “Airplanes” or choose a photo of your own.", see: "A small detector draws the boxes in your browser, and the router’s rules do the counting. The first picture loads 33 MB.", go: "live?at=photo", k: "what" },
    { id: "p7", t: "Play against the systems", do: "Draw a box on each of five test pictures.", see: "Your overlap beside the archived answers of this work and of Qwen3-VL-8B.", go: "live?at=challenge", k: "arch" }]],
  ["Evidence", [
    { id: "e1", t: "Open a wrong answer", do: "Choose a picture under any kind of mistake.", see: "The simulator shows that question and the block where it went wrong.", go: "findings?at=fx-fail", k: "arch" },
    { id: "e2", t: "Check the published numbers", do: "Open the list of checks under the control.", see: "Every row says “identical”: the accuracy computed again from the single answers is the archived one.", go: "results?at=res-ctl", k: "arch" }]],
  ["The site itself", [
    { id: "s1", t: "Use it without internet", do: "Press “Save for offline use”, wait for the message, switch the internet off and load the page again.", see: "The site opens as before, the simulator and the playground too.", go: "about?at=kit", k: "text" },
    { id: "s2", t: "Show it on a projector", do: "On a computer, press “Presenter view” at the top.", see: "Larger text and larger controls. Press it again to go back.", go: "how?sys=router", k: "text" }]]
];
/** Which part does what, and who made it. [part, its job, link] */
export const PARTS = [
  ["Made for this work", "Plain code and instruction texts, written and tested in the dissertation.", [
    ["Rule parser and decidable check", "Read the fixed-form line and decide, with a plain yes or no, whether code may write the program. Blocks 3 and 4 of the router.", "how?sys=router"],
    ["Template program", "Fills in the program for a counting question without a language model. Block 5 of the router.", "how?sys=router"],
    ["group_lines and order_from", "Sort boxes into rows or columns and count them from a side.", "live?at=play"],
    ["Prompt specification, C2 to C5 and C5-G", "Tells the code model which tools exist, what a program must return and when to use what. C1 is the prompt released with ViperGPT.", "results?at=res-rc"],
    ["Static check and result checks G1, G4", "G1: can the program return a region at all? G4: is the answer more than the whole picture?", "how?sys=guard"],
    ["Reworded questions", "Four more wordings of every counting question, written by a fixed grammar.", `explorer?${P26}`]]],
  ["Idea from a paper, built again here", "", [
    ["Visual programs", "A language model writes a program that calls vision tools. From ViperGPT, ICCV 2023.", "findings?at=fx-rel"],
    ["Property test and fallback", "Test the answer with questions written from the sentence, and use a simpler answer when the test fails. From PropTest, 2024.", "findings?at=fx-rel"]]],
  ["Models by others, used as released", "None was trained or changed.", [
    ["Qwen2.5-Coder-7B, Qwen team", "Writes the fixed-form line of the router, and programs.", "models"],
    ["DeepSeek-Coder-V2-Lite, DeepSeek", "Writes programs, and every property test.", "models"],
    ["Yi-Coder-9B, 01.AI", "Third writer of programs, for the comparison.", "models"],
    ["SAM 3, Meta", "Finds the objects: find() in the programs, and the detector that answers when a check fails.", "models"],
    ["SigLIP 2, Google", "Judges attributes such as colour in programs and property tests.", "models"],
    ["Depth Anything V2", "Says what is nearer and what is further away.", "models"],
    ["GLIP-L, CLIP and MiDaS", "The older tools, kept for the comparison with ViperGPT.", "models"],
    ["Qwen3-VL-8B, Qwen team", "The system to compare with. It draws the box directly and writes no program.", "findings"]]],
  ["Test sets by others", "", [
    ["OpenRef, 2026", "Counting, every match and one object.", "about?at=data"],
    ["RefCOCO, RefCOCO+ and RefCOCOg", "Everyday photos with sentences written by people.", "about?at=data"],
    ["gRefCOCO and Ref-Adv-s", "Sentences that match nothing, and look-alike objects. Only totals are shown here, because of their licences.", "about?at=data"]]],
  ["Only on this website, not in the system", "", [
    ["YOLOX-s, Megvii", "The small detector for pictures of your own.", "live?at=photo"]]]
];
const ROUTES = [
  ["A quick look", [["The short film", "how?at=film-short"], ["One question, start to end", "overview?at=ov-demo"], ["Where it leads, and where it does not", "overview?at=ov-leads"]]],
  ["Hands on", [["Follow a counting question", `how?sys=router&${P26}`], ["Move things in the playground", "live?at=play"], ["Count in your own picture", "live?at=photo"], ["Play against the systems", "live?at=challenge"]]],
  ["For an examiner", [["Best result of every model", "results?at=res-best"], ["Differences with intervals", "results?at=res-diff"], ["Hypotheses, the false ones too", "findings?at=fx-hyp"], ["Where it goes wrong", "findings?at=fx-fail"], ["What the work does not show", "findings?at=fx-lim"]]],
  ["To give a talk", [["Handout and offline copy", "about?at=kit"], ["Whole test set on the figure", "how?sys=guard&view=all"], ["Figures to download", "about?at=files"]]]
];

export function mountGuide(root, E, tour) {
  const { h, $$ } = E, tag = k => h("span", { class: `g-k k-${k}` }, KINDS[k][0]), sec = (id, t, d, ...k) => h("div", { class: "anchor", id }, h("h2", { class: "sec-h" }, t), h("p", { class: "sec-p" }, d), ...k);
  const load = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch { return new Set(); } }, done = load(), keep = () => { try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch { /* storage blocked */ } };
  /* where to start */
  const start = h("div", { class: "g-start" }, ...ROUTES.map(([t, L]) => h("div", {}, h("h3", {}, t), h("ol", {}, ...L.map(([n, go]) => h("li", {}, h("a", { href: `#${go}` }, n)))), t === "A quick look" ? h("button", { type: "button", class: "linkbtn", onclick: tour }, "Or take the guided tour") : null)));
  /* the map, with a filter */
  let use = "all"; const find = h("input", { type: "search", placeholder: "Search, for example: video, cost, rows", "aria-label": "Search the map" }), none = h("p", { class: "muted", hidden: true, role: "status" }, "Nothing on the map fits. Try another word, or choose Everything.");
  const chips = h("div", { class: "seg", role: "group", "aria-label": "What are you looking for?" }, ...USES.map(([v, t]) => h("button", { type: "button", "data-v": v, "aria-pressed": String(v === use), onclick: () => { use = v; $$("button", chips).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v))); filter(); } }, t)));
  const lanes = MAP.map(p => { const T = p.items.map(([t, d, go, k, u]) => { const e = h("a", { class: "g-t", href: `#${go}` }, h("b", {}, t), h("span", {}, d), tag(k)); e._q = `${p.t} ${t} ${d} ${KINDS[k][0]}`.toLowerCase(); e._u = u.split(" "); return e; }), el = h("section", { class: "g-lane", "aria-label": p.t }, h("div", { class: "g-page" }, h("h3", {}, h("a", { href: `#${p.v}` }, p.t)), h("p", { class: "small" }, p.d)), h("div", { class: "g-tiles" }, ...T)); return { el, T }; });
  function filter() { const w = find.value.toLowerCase().split(/\s+/).filter(Boolean); let n = 0; lanes.forEach(l => { let m = 0; l.T.forEach(e => { const ok = (use === "all" || e._u.includes(use)) && w.every(x => e._q.includes(x)); e.hidden = !ok; m += ok; }); l.el.hidden = !m; n += m; }); none.hidden = n > 0; }
  find.addEventListener("input", filter);
  /* tests, with ticks that stay in this browser */
  const all = TESTS.flatMap(([, L]) => L), count = h("p", { class: "g-count", role: "status" }), bar = h("i"), tell = () => { const n = all.filter(t => done.has(t.id)).length; count.textContent = `${n} of ${all.length} tried`; bar.style.width = `${100 * n / all.length}%`; again.hidden = !n; };
  const again = h("button", { type: "button", class: "linkbtn", onclick: () => { done.clear(); keep(); $$("input[type=checkbox]", tests).forEach(c => { c.checked = false; }); tell(); } }, "Clear the ticks");
  const tests = h("div", { class: "g-tests" }, ...TESTS.map(([g, L]) => h("section", { "aria-label": g }, h("h3", {}, g), ...L.map(t => { const id = `gt-${t.id}`, c = h("input", { type: "checkbox", id }); c.checked = done.has(t.id); c.addEventListener("change", () => { c.checked ? done.add(t.id) : done.delete(t.id); keep(); tell(); });
    return h("div", { class: "g-test" }, c, h("label", { for: id }, t.t), h("p", {}, h("b", {}, "Do: "), t.do), h("p", {}, h("b", {}, "You should see: "), t.see), h("div", { class: "g-go" }, h("a", { class: "btn sm", href: `#${t.go}`, "aria-label": `Open: ${t.t}` }, "Open"), tag(t.k))); }))));
  /* who does what */
  const who = h("div", { class: "g-who" }, ...PARTS.map(([t, d, L]) => h("section", { "aria-label": t }, h("div", {}, h("h3", {}, t), d ? h("p", { class: "small" }, d) : null), h("dl", {}, ...L.flatMap(([n, w, go]) => [h("dt", {}, h("a", { href: `#${go}` }, n)), h("dd", {}, w)])))));
  const read = h("div", { class: "scroll" }, h("table", { class: "tbl g-read" }, h("thead", {}, h("tr", {}, ...["Mark", "What it is", "Can it be quoted?"].map(x => h("th", { scope: "col" }, x)))), h("tbody", {}, ...Object.entries(KINDS).map(([k, [, a, b]]) => h("tr", {}, h("th", { scope: "row" }, tag(k)), h("td", {}, a), h("td", {}, b))))));
  root.replaceChildren(
    sec("g-start", "Where to start", "Four short routes through the site.", start),
    sec("g-map", "Map of the site", "Every page and what is on it. Choose what you are looking for, or search.", h("div", { class: "g-tools" }, chips, find), h("div", { class: "g-map" }, ...lanes.map(l => l.el)), none),
    sec("g-test", "What you can test", "Each line says what to do and what should happen. Tick what you have tried; the ticks stay in this browser.", h("div", { class: "g-prog" }, count, h("div", { class: "g-bar", "aria-hidden": "true" }, bar), again), tests),
    sec("g-who", "Which part does what", "What was made for this work, what follows a paper, and what others made. Each name leads to the place where it can be seen.", who),
    sec("g-read", "What the marks mean", "Every entry above carries a mark. It says where the content comes from and how far it can be used.", read,
      h("h3", { class: "g-no" }, "What this public copy cannot do"), h("ul", { class: "ul" }, h("li", {}, "Answer a new sentence with the full system. That needs the code models and SAM 3 on a GPU, so recorded runs take their place. New counting questions work, because rules answer them."), h("li", {}, "Show pictures or sentences of gRefCOCO and Ref-Adv-s. Only totals are shown, because of their licences."))));
  tell();
}
