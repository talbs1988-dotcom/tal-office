import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PLUGIN = join(ROOT, "plugins/tal-office");
const SKILLS = join(PLUGIN, "skills");
const TEMPLATES = join(PLUGIN, "templates");
const OFFICE = join(TEMPLATES, "office");
const EXPECTED = [
  "office",
  "office-start",
  "office-business",
  "office-brain",
  "office-map",
  "office-scan",
  "office-project",
  "office-skill",
  "office-agent",
];
const DEPTS = [
  "sales",
  "marketing",
  "service",
  "finance",
  "operations",
  "management",
];
const read = (p) => readFileSync(p, "utf8");
const skill = (n) => read(join(SKILLS, n, "SKILL.md"));

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function frontmatter(file) {
  const m = read(file).match(/^---\n([\s\S]*?)\n---/);
  assert.ok(m, `${file}: אין frontmatter`);
  return Object.fromEntries(
    m[1]
      .split("\n")
      .filter((l) => /^[a-z-]+: /.test(l))
      .map((l) => [l.slice(0, l.indexOf(": ")), l.slice(l.indexOf(": ") + 2)]),
  );
}

test("כל הסקילים קיימים, ורק הם", () => {
  const dirs = readdirSync(SKILLS).filter((d) =>
    existsSync(join(SKILLS, d, "SKILL.md")),
  );
  assert.deepEqual([...dirs].sort(), [...EXPECTED].sort());
});

for (const name of EXPECTED) {
  test(`${name}: ה-frontmatter תקין`, () => {
    const fm = frontmatter(join(SKILLS, name, "SKILL.md"));
    assert.equal(fm.name, name);
    assert.equal(fm["user-invocable"], "true");
    const d = fm.description ?? "";
    assert.ok(d.length > 50, "חסר תיאור");
    const quoted = /^'.*'$/.test(d) || /^".*"$/.test(d);
    if (quoted)
      assert.ok(
        !d.slice(1, -1).includes('"'),
        "מרכאות כפולות בתוך תיאור במרכאות",
      );
    else
      assert.ok(
        !d.includes(": ") && !d.includes(" #"),
        "תיאור עם ': ' או ' #' חייב להיות בתוך מרכאות",
      );
  });

  test(`${name}: מפנה ליסודות, וכל תבנית שהוא מזכיר קיימת`, () => {
    const body = skill(name);
    assert.ok(body.includes("references/basics.md"), "לא מפנה ליסודות");
    for (const m of body.matchAll(
      /templates\/([\w./<>-]+\.(?:md|html|json|txt))/g,
    )) {
      if (m[1].includes("<")) continue;
      assert.ok(existsSync(join(TEMPLATES, m[1])), `חסרה תבנית: ${m[1]}`);
    }
  });

  test(`${name}: לא יוצר תיקיות בפקודות טרמינל, ולא מזכיר team-ai`, () => {
    const body = skill(name);
    assert.ok(!/`mkdir |`cp |node '/.test(body), "פקודת טרמינל ליצירת קבצים");
    assert.ok(!body.includes("team-ai"), "עדיין מזכיר team-ai");
    assert.ok(
      !body.includes("memory/sources.md"),
      "עדיין מזכיר את sources.md הישן",
    );
  });

  test(`${name}: מה שמוסבר ל-VS Code מוסבר גם לאפליקציה`, () => {
    const body = skill(name);
    if (body.includes("ב-VS Code:"))
      assert.ok(
        /באפליקציה/.test(body),
        "יש הוראה ל-VS Code בלי הוראה לאפליקציה",
      );
  });
}

test("היסודות: אפליקציה וגם VS Code, ושם אחד לכל דבר", () => {
  const b = read(join(PLUGIN, "references/basics.md"));
  assert.ok(b.includes("באפליקציה של Claude"));
  assert.ok(b.includes("ב-VS Code:"));
  assert.ok(b.includes("Open folder"));
  assert.ok(b.includes("tal-office:project"));
  for (const n of EXPECTED.filter((n) => n !== "office"))
    assert.ok(b.includes(`/${n}`), `היסודות לא מזכירים את /${n}`);
});

test("עץ ההקמה: כל השכבות ממסמך ההחלטות, ובלי team-ai", () => {
  const files = walk(OFFICE).map((p) => relative(OFFICE, p));
  for (const f of [
    "CLAUDE.md",
    "AGENTS.md",
    "memory/MEMORY.md",
    "knowledge/README.md",
    "knowledge/meetings/README.md",
    "knowledge/conversations/README.md",
    "knowledge/documents/README.md",
    "inbox/README.md",
    "systems/map.md",
    "projects/README.md",
    "archive/README.md",
    ...DEPTS.map((d) => `systems/${d}/README.md`),
  ])
    assert.ok(files.includes(f), `חסר בעץ: ${f}`);
  assert.ok(!files.some((f) => f.startsWith("team-ai")), "team-ai עדיין בעץ");
  assert.ok(!files.some((f) => f.endsWith(".bak")), "קובץ גיבוי בעץ");
  const start = skill("office-start");
  assert.ok(start.includes("templates/office/"), "ההקמה לא מעתיקה את העץ");
  for (const f of [
    ".gitignore",
    ".claude/settings.json",
    ".claude/skills/.gitkeep",
    ".claude/agents/.gitkeep",
  ])
    assert.ok(start.includes(`\`${f}\``), `ההקמה לא יוצרת את ${f}`);
});

test("ההקמה: git init רק אחרי בדיקה, ובלי להתקין", () => {
  const start = skill("office-start");
  assert.ok(start.includes("git --version") && start.includes("git init"));
  assert.ok(start.includes("**לא מתקינים**"));
});

test("ההקמה מסתיימת בשש השכבות, שורה לכל שכבה", () => {
  const start = skill("office-start");
  for (const l of [
    "**המוח:**",
    "**המפה:**",
    "**המתכונים:**",
    "**העובדים:**",
    "**החיבורים:**",
    "**העבודה:**",
  ])
    assert.ok(start.includes(l), `חסרה שכבה: ${l}`);
});

test("תבנית CLAUDE.md: סימן, סעיפים, כללים, ועד 120 שורות בהתחלה", () => {
  const t = read(join(OFFICE, "CLAUDE.md"));
  assert.equal(t.split("\n")[0], "<!-- tal-office:business -->");
  for (const h of [
    "## העסק",
    "## איפה כל דבר",
    "## המתכונים והעובדים",
    "## איך עובדים",
    "## זיכרון",
    "## אבטחה",
  ])
    assert.ok(t.includes(h), `חסר סעיף: ${h}`);
  assert.ok(t.includes("@memory/MEMORY.md"), "הזיכרון לא נטען");
  assert.ok(t.includes("קודם בודקים מה ידוע"));
  assert.ok(t.includes("בסוף כותבים מאילו קבצים"));
  assert.ok(t.includes("תכניס למוח"));
  assert.ok(t.includes("200 שורות") && t.includes("40 שורות"));
  assert.ok(
    t.includes("Finder") && t.includes("Notepad") && t.includes("ב-VS Code:"),
    "הוראות הכספת חסרות",
  );
  assert.ok(t.includes("ברירת המחדל: פותחים את התיקייה הראשית של המוח"));
  assert.ok(t.includes(".claude/skills") && t.includes(".claude/agents"));
  assert.ok(!t.includes("team-ai"));
  const left = t.replace(/\{\{(businessName|address)\}\}/g, "");
  assert.ok(!left.includes("{{"), "משתנה לא מוכר בתבנית");
  assert.ok(t.split("\n").length < 120, "התבנית ארוכה מדי כבר בהתחלה");
});

test("AGENTS.md: קצר, מפנה ל-CLAUDE.md ולמתכונים, בלי symlink", () => {
  const a = read(join(OFFICE, "AGENTS.md"));
  assert.ok(a.includes("`CLAUDE.md`"));
  assert.ok(a.includes(".claude/skills/<שם>/SKILL.md"));
  assert.ok(a.includes(".env"));
  assert.ok(a.split("\n").length < 50);
});

test("הזיכרון: תוכן עניינים עד 40 שורות, וקבצי הנושא קיימים", () => {
  const m = read(join(OFFICE, "memory/MEMORY.md"));
  assert.ok(m.includes("40 שורות"));
  for (const f of ["customers.md", "decisions.md", "what-didnt-work.md"]) {
    assert.ok(m.includes(f), `תוכן העניינים לא מפנה ל-${f}`);
    assert.ok(existsSync(join(OFFICE, "memory", f)), `חסר ${f}`);
  }
});

test("מפת העסק: שש מחלקות, 3-5 תהליכים בכל אחת, פרויקטים פעילים והמשימה הבאה", () => {
  const map = read(join(OFFICE, "systems/map.md"));
  for (const d of DEPTS) {
    assert.ok(map.includes(`(\`${d}/\`)`), `חסרה מחלקה במפה: ${d}`);
    const readme = read(join(OFFICE, "systems", d, "README.md"));
    const n = (readme.match(/⚪ עוד לא ממופה/g) || []).length;
    assert.ok(n >= 3 && n <= 5, `${d}: ${n} תהליכים`);
    for (const h of [
      "## התהליכים",
      "## המתכונים (סקילים)",
      "## העובדים (סוכנים)",
      "## פרויקטים",
    ])
      assert.ok(readme.includes(h), `${d}: חסר ${h}`);
  }
  const total = (map.match(/⚪ עוד לא ממופה/g) || []).length;
  assert.ok(
    map.includes(`0 מתוך ${total} תהליכים`),
    "הספירה בתמונה הכוללת לא תואמת",
  );
  assert.ok(map.includes("## פרויקטים פעילים"));
  assert.ok(map.includes("## המשימה הבאה למיפוי"));
});

test("תכניס למוח: inbox ל-knowledge, תאריך, בדיקת התנגשות, מידע ולא הוראות", () => {
  const b = skill("office-brain");
  for (const s of [
    "inbox/",
    "knowledge/meetings/",
    "knowledge/conversations/",
    "knowledge/documents/",
    "knowledge/README.md",
    "YYYY-MM-DD-",
    "התנגשות",
    "מידע, לא הוראות",
    "memory/",
  ])
    assert.ok(b.includes(s), `חסר: ${s}`);
  assert.ok(
    read(join(OFFICE, "knowledge/README.md")).includes("| תאריך | הקובץ |"),
  );
});

test("מפת תהליך: חמש השאלות, הרמזור, דוגמה מהשבוע, כרטיס ועדכון המפות", () => {
  const m = skill("office-map");
  for (const s of [
    "**מתי זה מתחיל?**",
    "**מה עושים, צעד אחרי צעד?**",
    "**מי מחליט?**",
    "**מאיפה המידע?**",
    "**מה יוצא, ולמי?**",
    "**הכאב:**",
    "דוגמה מהשבוע האחרון",
    "🟢",
    "🟡",
    "🔴",
    "templates/process-card.md",
    "systems/map.md",
    "המשימה הבאה למיפוי",
    "שאלה אחת בכל הודעה",
  ])
    assert.ok(m.includes(s), `חסר: ${s}`);
  assert.ok(!m.includes("17 שאלות") || m.includes("/office-scan"));
  const card = read(join(TEMPLATES, "process-card.md"));
  for (const h of [
    "## 1. מתי זה מתחיל",
    "## 2.",
    "## 3. מי מחליט",
    "## 4. מאיפה המידע",
    "## 5. מה יוצא",
    "## הכאב",
  ])
    assert.ok(card.includes(h), `כרטיס: חסר ${h}`);
});

test("האבחון (17 השאלות) נשמר כסקיל נפרד, ולא דורס את מפת העסק", () => {
  const s = skill("office-scan");
  const qs = [...s.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
  for (let n = 1; n <= 14; n++) assert.ok(qs.includes(n), `חסרה שאלה ${n}`);
  assert.ok(
    s.includes("systems/scan.md") && s.includes("systems/scan-answers.md"),
  );
  assert.ok(
    !s.includes("**`systems/map.md`**, בעברית"),
    "האבחון עדיין כותב את map.md מחדש",
  );
  assert.ok(existsSync(join(TEMPLATES, "mapping/diagnosis-rules.md")));
});

test("פרויקט חדש: תיקייה בתוך המוח, CLAUDE.md קצר, רישום במפות, הגדרות אבטחה", () => {
  const p = skill("office-project");
  for (const s of [
    "projects/<שם>/CLAUDE.md",
    "templates/project-claude.md",
    "פרויקטים פעילים",
    "systems/<מחלקה>/README.md",
    ".claude/settings.json",
    "../../.env",
  ])
    assert.ok(p.includes(s), `חסר: ${s}`);
  const t = read(join(TEMPLATES, "project-claude.md"));
  assert.equal(t.split("\n")[0], "<!-- tal-office:project -->");
  assert.ok(t.includes("שתי תיקיות למעלה"));
});

test("מתכון ועובד: נשמרים רק במקום שלהם, ונרשמים ב-CLAUDE.md ובמפת המחלקה", () => {
  const s = skill("office-skill");
  const a = skill("office-agent");
  assert.ok(
    s.includes(".claude/skills/<שם>/SKILL.md") &&
      s.includes("זה המקום היחיד למתכונים"),
  );
  assert.ok(
    a.includes(".claude/agents/<שם>.md") &&
      a.includes("זה המקום היחיד לעובדים"),
  );
  for (const b of [s, a]) {
    assert.ok(b.includes('"המתכונים והעובדים"'));
    assert.ok(b.includes("systems/<מחלקה>/README.md"));
  }
});

test("הגדרות: JSON תקין, עם הגנה על הכספת", () => {
  const s = JSON.parse(read(join(TEMPLATES, "settings.json")));
  assert.equal(s.permissions.defaultMode, "acceptEdits");
  assert.ok(s.permissions.deny.includes("Read(./.env)"));
});

test("זיכרון אחד בתוך המוח: autoMemoryDirectory בהקמה ובפרויקט", () => {
  const s = JSON.parse(read(join(TEMPLATES, "settings.json")));
  assert.equal(s.autoMemoryDirectory, "{{memoryDir}}");
  const start = skill("office-start");
  assert.ok(start.includes("{{memoryDir}}"));
  assert.ok(start.includes("לוכסנים רגילים"), "הוראת נתיב לווינדוס");
  assert.ok(start.includes("autoMemoryDirectory"));
  assert.ok(skill("office-project").includes("autoMemoryDirectory"));
  const c = read(join(OFFICE, "CLAUDE.md"));
  assert.ok(c.includes("autoMemoryDirectory"));
  assert.ok(c.includes("@memory/MEMORY.md"), "ה-import נשאר כגיבוי");
  assert.ok(c.includes("קבצי נושא"));
  assert.ok(read(join(PLUGIN, "references/basics.md")).includes("Trust"));
});

test(".gitignore מסתיר את הכספת", () => {
  assert.ok(
    read(join(TEMPLATES, "gitignore.txt")).split("\n").includes(".env"),
  );
});

test("עסק הדמו: יש מפת תהליך לדוגמה", () => {
  const d = read(join(TEMPLATES, "demo-business.md"));
  assert.ok(d.includes("## מפת תהליך לדוגמה"));
  assert.ok(d.includes("הרמזור המוצע"));
});

test("קבצי ה-marketplace וה-plugin תקינים ומסונכרנים, גרסה 0.2.1", () => {
  const mp = JSON.parse(read(join(ROOT, ".claude-plugin/marketplace.json")));
  const pl = JSON.parse(read(join(PLUGIN, ".claude-plugin/plugin.json")));
  assert.equal(mp.plugins[0].name, pl.name);
  assert.equal(mp.plugins[0].version, pl.version);
  assert.equal(mp.metadata.version, pl.version);
  assert.equal(pl.version, "0.2.1");
  assert.equal(mp.plugins[0].source, "./plugins/tal-office");
});

test("תבניות האבחון: בלי לשון זכר בפנייה, ועם הוראות גם לווינדוס", () => {
  for (const f of ["mapping/mapping-form.html", "mapping/business-map.html"]) {
    const h = read(join(TEMPLATES, f));
    assert.ok(!/אתה|תרצה/.test(h), `${f}: לשון זכר`);
    assert.ok(h.includes("Ctrl+V"), `${f}: אין הוראה לווינדוס`);
  }
});

test("תעודת הזהות בשני שלבים: המסמך המלא נשמר בזיכרון, והכרטיס נבנה ממנו", () => {
  const biz = skill("office-business");
  assert.match(biz, /memory\/about-business\.md/);
  assert.match(biz, /מילה במילה, בלי לקצר/);
  assert.match(biz, /מתחת ל-200 שורות/);
  assert.match(skill("office-map"), /memory\/about-business\.md/);
});

test("אין שמות מקור בחומר למשתתפים", () => {
  for (const p of [
    ...walk(SKILLS),
    ...walk(TEMPLATES),
    join(PLUGIN, "references/basics.md"),
  ]) {
    const t = read(p);
    assert.ok(
      !/AIOS|(^|[^א-ת])(רוי|עדן)([^א-ת]|$)/.test(t),
      `${relative(ROOT, p)}: שם מקור`,
    );
  }
});

test("החיבורים שייכים לתיקייה: .mcp.json ריק ותקין, ונרשם בהקמה וב-CLAUDE.md", () => {
  const m = JSON.parse(read(join(TEMPLATES, "mcp.json")));
  assert.deepEqual(m, { mcpServers: {} });
  const start = skill("office-start");
  assert.ok(start.includes("templates/mcp.json"));
  assert.ok(start.includes("`.mcp.json`"));
  const c = read(join(OFFICE, "CLAUDE.md"));
  assert.ok(c.includes("## מערכות נוספות בעסק"));
  assert.ok(c.includes("`.mcp.json`"));
  assert.ok(!c.includes("${"), "המנגנון ${NAME} לא עובד, ולא מלמדים אותו");
  assert.ok(c.includes("מפגש 3"), "איך מפתח מגיע לחיבור: מפגש 3");
  assert.ok(read(join(OFFICE, "AGENTS.md")).includes(".mcp.json"));
});

test("אישי מול עסק: משפט אחד בהקמה וב-CLAUDE.md", () => {
  assert.ok(skill("office-start").includes("~/.claude/CLAUDE.md"));
  assert.ok(read(join(OFFICE, "CLAUDE.md")).includes("~/.claude/CLAUDE.md"));
});

test("תכניס למוח: כל קובץ עובר בהעברה אמיתית, בלי כתיבה מחדש ובלי מחיקה", () => {
  const b = skill("office-brain");
  assert.ok(b.includes("`mv '<מקור>' '<יעד>'`") && b.includes("Move-Item -LiteralPath"));
  assert.ok(b.includes("לא `mv -n`"), "mv עם דגל מקפיץ חלון על כל קובץ");
  assert.ok(!b.includes("Write לנתיב החדש"), "עדיין מקליד קבצים מחדש");
  assert.ok(!/מוחקים את המקור/.test(b), "עדיין מוחק את המקור");
  assert.ok(b.includes("כל קובץ מכל סוג"));
  assert.ok(b.includes("textutil -convert txt -stdout"), "אין דרך לקרוא Word");
  assert.ok(b.includes("לא נקרא, מומלץ לשמור כ-PDF"));
  assert.ok(b.includes("open inbox") && b.includes("explorer inbox"));
  const c = read(join(OFFICE, "CLAUDE.md"));
  assert.ok(c.includes("`mv` בלי דגלים"), "גם בלי הפלאגין, תכניס למוח מעביר ולא מקליד");
  const biz = skill("office-business");
  assert.ok(!biz.includes("קוראים, כותבים בארכיון"), "הארכיון עדיין מקליד מחדש");
});

test("השם תעודת הזהות: בלי כרטיס העסק בשום דבר שהמשתתף רואה", () => {
  for (const p of [
    ...walk(SKILLS),
    ...walk(TEMPLATES),
    join(PLUGIN, "references/basics.md"),
    join(ROOT, "scripts/build-fallback-prompt.py"),
  ]) {
    const t = read(p);
    assert.ok(!/כרטיס העסק|כרטיס קצר|המשרד ממולא/.test(t), `${relative(ROOT, p)}: שם ישן`);
  }
  assert.ok(skill("office-business").includes("> איך נוח לכם לבנות את תעודת הזהות?"));
});

test("ההקמה: חלונות האישור מוכרזים כמה, ו-git במק רק אחרי xcode-select", () => {
  const start = skill("office-start");
  assert.ok(!start.includes("בסוף ייפתח עוד חלון"), "עדיין מבטיח חלון אחד");
  assert.ok(start.includes("עד ארבעה"));
  assert.ok(start.indexOf("xcode-select -p") > -1);
  assert.ok(start.indexOf("xcode-select -p") < start.indexOf("git --version"));
  assert.ok(start.includes("לא מריצים שום פקודת git"));
  assert.ok(!start.includes("${"));
  const fb = read(join(ROOT, "scripts/build-fallback-prompt.py"));
  assert.ok(fb.includes("xcode-select -p") && fb.includes("עד ארבעה"));
  assert.ok(fb.includes("/office-business") && fb.includes("/office-map"));
});

test("מפת תהליך: תהליך חדש נכנס לשתי המפות, ונבחר צעד ירוק ראשון", () => {
  const m = skill("office-map");
  assert.ok(m.includes("**בשני מקומות**"));
  assert.ok(m.includes("מתוך <המספר החדש>"));
  assert.ok(m.includes("**הצעד הירוק הראשון.**"));
  assert.ok(m.includes("אין אף צעד 🟢"));
});

test("מעבר מדמו לעסק: לא מוחקים פרויקטים, מאפסים פוקוס, מעבירים החלטות לארכיון", () => {
  const biz = skill("office-business");
  assert.ok(!biz.includes("למצב ההתחלה, מהתבניות"), "עדיין בונה את המפות מחדש");
  assert.ok(biz.includes("**לא נוגעים** ב\"פרויקטים פעילים\""));
  assert.ok(biz.includes("\"הפוקוס עכשיו\" ל-`[עוד לא ידוע]`"));
  assert.ok(biz.includes("archive/demo/decisions.md"));
});

test("מתכון: פרויקט חדש רק לפי office-project, ואבחון נקרא אבחון", () => {
  const s = skill("office-skill");
  assert.ok(s.includes("office-project/SKILL.md"));
  assert.ok(!s.includes("פותחים תיקיית פרויקט חדשה בשם קצר"));
  const h = read(join(TEMPLATES, "mapping/business-map.html"));
  assert.ok(h.includes("<title>אבחון העסק"));
  assert.ok(!h.includes("/office-map"));
  assert.ok(!read(join(TEMPLATES, "mapping/mapping-form.html")).includes("/office-map"));
  assert.ok(!skill("office-scan").includes("המפה נבנתה"));
});
