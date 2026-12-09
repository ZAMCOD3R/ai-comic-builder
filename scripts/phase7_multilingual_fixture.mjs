import path from "node:path";
import Database from "better-sqlite3";

const root = process.cwd();
const db = new Database(path.resolve(root, "test-results", "phase7", "aicomic.db"));
db.pragma("foreign_keys = ON");
const projectId = "phase7-editorial-project";
const now = Date.now();
const artBase = "test-results/phase7/uploads/projects/phase7-editorial-project/storybooks/phase7-editorial-book/fixture-art";
const art = (name) => `${artBase}/${name}`;

const bookSql = db.prepare(`
  INSERT INTO storybook_documents
    (id, project_id, title, subtitle, language, visual_style, status, cover_image_url, cover_caption, credits_text, qc_report_json, latest_pdf_url, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, 'premium editorial graphic novel', 'ready', ?, ?, ?, '{}', NULL, ?, ?)
  ON CONFLICT(id) DO UPDATE SET title=excluded.title, subtitle=excluded.subtitle, language=excluded.language, cover_caption=excluded.cover_caption, latest_pdf_url=NULL, updated_at=excluded.updated_at
`);
const chapterSql = db.prepare(`
  INSERT INTO storybook_chapters (id, book_id, project_id, chapter_order, heading, summary, created_at, updated_at)
  VALUES (?, ?, ?, 1, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET heading=excluded.heading, summary=excluded.summary, updated_at=excluded.updated_at
`);
const blockSql = db.prepare(`
  INSERT INTO storybook_blocks
    (id, chapter_id, book_id, project_id, block_order, block_type, title, text_content, caption, dialogue_json, character_ids, visual_prompt, camera_angle, mood, panel_count, panels_json, image_url, versions_json, quality_status, quality_notes, status, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, '[]', 'unchecked', '[]', 'ready', ?, ?)
  ON CONFLICT(id) DO UPDATE SET title=excluded.title, text_content=excluded.text_content, caption=excluded.caption, dialogue_json=excluded.dialogue_json, panels_json=excluded.panels_json, image_url=excluded.image_url, quality_status='unchecked', updated_at=excluded.updated_at
`);

function seedBook(config) {
  const chapterId = `${config.bookId}-chapter`;
  bookSql.run(
    config.bookId,
    projectId,
    config.title,
    config.subtitle,
    config.language,
    art("cover.jpg"),
    config.coverCaption,
    config.credits,
    now,
    now
  );
  chapterSql.run(chapterId, config.bookId, projectId, config.chapterHeading, config.chapterSummary, now, now);
  blockSql.run(
    `${config.bookId}-narration`, chapterId, config.bookId, projectId, 1, "narration", config.narrationTitle,
    config.narration, config.narrationCaption, "[]", "", "wide", "foreboding", 1, "[]", null, now, now
  );
  blockSql.run(
    `${config.bookId}-hero`, chapterId, config.bookId, projectId, 2, "hero_illustration", config.heroTitle,
    config.heroText, config.heroCaption, JSON.stringify([{ speaker: config.speaker, text: config.dialogue, type: "speech" }]),
    "Retrofuturist Indian city beneath a mechanical monsoon, cinematic pure comic artwork, no words or lettering", "low angle", "heroic", 1, "[]", art("hero.jpg"), now, now
  );
  blockSql.run(
    `${config.bookId}-sequence`, chapterId, config.bookId, projectId, 3, "panel_sequence_2", config.sequenceTitle,
    config.sequenceText, config.sequenceCaption, "[]", "", "dynamic", "urgent", 2,
    JSON.stringify([
      { panelOrder: 1, prompt: "Radio warning in dark workshop, pure artwork", caption: config.panelOneCaption, cameraAngle: "close up", characterIds: [], dialogueLines: [{ speaker: config.speaker, text: config.panelDialogue, type: "speech" }], imageUrl: art("panel-1.jpg"), versions: [] },
      { panelOrder: 2, prompt: "Observatory opens over river, pure artwork", caption: config.panelTwoCaption, cameraAngle: "wide", characterIds: [], dialogueLines: [], imageUrl: art("panel-2.jpg"), versions: [] }
    ]), null, now, now
  );
}

db.transaction(() => {
  seedBook({
    bookId: "phase7-telugu-book",
    language: "te",
    title: "యాంత్రిక వర్షం",
    subtitle: "ప్రతి మరచిపోయిన వాగ్దానాన్ని గుర్తుంచుకున్న తుఫాను",
    coverCaption: "వర్ధన నగరంపై మేల్కొన్న జ్ఞాపకాల తుఫాను.",
    credits: "కథ మరియు రూపకల్పన: ZAM AI Comic Builder Pro — తెలుగు ముద్రణ పరీక్ష.",
    chapterHeading: "ఆకాశం గుర్తుంచుకుంది",
    chapterSummary: "యంత్రాల గర్జనతో వర్ధన నగరానికి అసాధ్యమైన వర్షం తిరిగి వచ్చింది.",
    narrationTitle: "మొదటి చినుకుకు ముందు",
    narration: "పన్నెండు సంవత్సరాలుగా వర్ధన మేఘాలను లెక్కించింది. పదమూడవ రాత్రి ఆకాశం తెరుచుకుంది; నీటితో కాదు, లక్షల ఇత్తడి చక్రాల శబ్దంతో.",
    narrationCaption: "లెక్కించడం నేర్చుకున్న ఆకాశం కింద నగరం వేచి ఉంది.",
    heroTitle: "విరిగిన ఆకాశం",
    heroText: "మాయ సేన్ భవనం పై నిలబడగా మేఘాల వెనుక ప్రకాశించే చక్రాలు తిరిగాయి.",
    heroCaption: "వర్ధనపై మొదటి అసాధ్యమైన తుఫాను.",
    speaker: "మాయ",
    dialogue: "ఈ వర్షం నీటిని తీసుకురాలేదు. ఇది జ్ఞాపకాలను తీసుకెళ్లడానికి వచ్చింది.",
    sequenceTitle: "హెచ్చరిక మరియు చీలిక",
    sequenceText: "ఒకేసారి రెండు సంఘటనలు జరిగాయి: మూగ రేడియో హెచ్చరించింది, పాత పరిశీలనా గోపురం నదిపై తెరుచుకుంది.",
    sequenceCaption: "తుఫాను దాడి చేసే ముందు మాట్లాడింది.",
    panelOneCaption: "పన్నెండు నిశ్శబ్ద సంవత్సరాల తరువాత స్వరం తిరిగి వచ్చింది.",
    panelTwoCaption: "పాత గోపురం గాయంలా తెరుచుకుంది.",
    panelDialogue: "మాయ, నువ్వు నన్ను ఆపలేదు. నన్ను మర్చిపోయావు.",
  });
  seedBook({
    bookId: "phase7-roman-hindi-book",
    language: "hi-Latn",
    title: "Yaadon Ki Machine Baarish",
    subtitle: "Ek toofan jo har toota hua vaada yaad rakhta hai",
    coverCaption: "Vardhana ke upar jaagti hui yaadon ki machine.",
    credits: "Kahani aur layout: ZAM AI Comic Builder Pro — Roman Hindi print test.",
    chapterHeading: "Aasmaan Ko Sab Yaad Tha",
    chapterSummary: "Vardhana ka namumkin monsoon ek machine ki dhadkan ke saath laut aaya.",
    narrationTitle: "Pehli Boond Se Pehle",
    narration: "Barah saal tak Vardhana ne badalon ko udhaar ki tarah gina. Terahvin raat aasmaan paani se nahi, laakhon peetal ke daanton ki awaaz se khula.",
    narrationCaption: "Shehar ek aise aasmaan ke neeche intezar kar raha tha jo gin-na seekh chuka tha.",
    heroTitle: "Toota Hua Aasmaan",
    heroText: "Maya Sen archive ki chhat par khadi thi jab badalon ke peeche roshni wale gears ghoomne lage.",
    heroCaption: "Vardhana ke upar pehla namumkin toofan.",
    speaker: "Maya",
    dialogue: "Yeh baarish paani nahi laayi. Yeh yaadein lene aayi hai.",
    sequenceTitle: "Chetavni Aur Darar",
    sequenceText: "Do pal ek saath khule: band radio ne chetavni di aur purani observatory nadi ke upar phat gayi.",
    sequenceCaption: "Toofan vaar karne se pehle bol pada.",
    panelOneCaption: "Barah khamosh saalon ke baad awaaz wapas aayi.",
    panelTwoCaption: "Purani observatory zakhm ki tarah khul gayi.",
    panelDialogue: "Maya, tumne mujhe band nahi kiya tha. Sirf bhool gayi thi.",
  });
}).immediate();

db.close();
console.log(JSON.stringify({ books: ["phase7-telugu-book", "phase7-roman-hindi-book"] }));
