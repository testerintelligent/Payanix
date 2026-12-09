import React from "react";
import { Box, Paper, Tooltip, Typography } from "@mui/material";

// Word cloud shared by the PRISM and Agal "Ghilly" pages.

// Word colours, cycled by rank so neighbouring words stay distinguishable.
const WORD_COLORS = ["#6846C6", "#4299e1", "#887bab", "#2d2540", "#00838f", "#8e44ad"];

const MIN_FONT = 14; // px, for the least frequent name
const MAX_FONT = 56; // px, for the most frequent name

export interface WordEntry {
  text: string;
  count: number;
}

// Counts how often each name occurs; names are grouped case-insensitively,
// keeping the spelling seen first. Blank names are skipped.
export const buildWords = (names: (string | undefined | null)[]): WordEntry[] => {
  const counts = new Map<string, WordEntry>();
  names.forEach((raw) => {
    const name = (raw || "").trim();
    if (!name) return;
    const key = name.toLowerCase();
    const entry = counts.get(key);
    if (entry) entry.count += 1;
    else counts.set(key, { text: name, count: 1 });
  });
  return Array.from(counts.values()).sort(
    (a, b) => b.count - a.count || a.text.localeCompare(b.text)
  );
};

// Common English words left out of free-text word clouds.
const STOP_WORDS = new Set(
  (
    "a about above after again all also am an and any are as at be because been before being " +
    "below between both but by can could did do does doing down during each few for from further " +
    "had has have having he her here hers him his how i if in into is it its itself just me more " +
    "most my no nor not now of off on once only or other our ours out over own same she should so " +
    "some such than that the their theirs them then there these they this those through to too " +
    "under until up us very was we were what when where which while who whom why will with would " +
    "you your yours need needs needed improve improvement improvements improving bit lot little " +
    "much well good better still etc"
  ).split(" ")
);

// Splits free text into lower-case words, skipping stop words, numbers and
// words shorter than three letters.
export const extractWords = (texts: (string | undefined | null)[]): string[] =>
  texts.flatMap((text) =>
    (text || "")
      .toLowerCase()
      .split(/[^a-z']+/)
      .map((w) => w.replace(/^'+|'+$/g, ""))
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
  );

// Puts the biggest words in the middle and alternates the rest to either
// side, so the cloud looks balanced rather than sorted.
const centreOut = <T,>(items: T[]): T[] => {
  const out: T[] = [];
  items.forEach((item, i) => (i % 2 === 0 ? out.push(item) : out.unshift(item)));
  return out;
};

export const WordCloud: React.FC<{
  words: WordEntry[];
  // Noun for the tooltip count, e.g. ["PRISM entry", "PRISM entries"].
  unit: [string, string];
  emptyMessage: string;
  ariaLabel: string;
}> = ({ words, unit, emptyMessage, ariaLabel }) => {
  if (words.length === 0) {
    return (
      <Box sx={{ py: 6, textAlign: "center", color: "#94a3b8" }}>
        <Typography variant="body1">{emptyMessage}</Typography>
      </Box>
    );
  }

  const max = words[0].count;
  const min = words[words.length - 1].count;
  // Square-root scaling keeps one very frequent name from dwarfing everyone else.
  const fontSize = (count: number) =>
    max === min
      ? (MIN_FONT + MAX_FONT) / 2
      : MIN_FONT +
        ((Math.sqrt(count) - Math.sqrt(min)) / (Math.sqrt(max) - Math.sqrt(min))) *
          (MAX_FONT - MIN_FONT);

  const ranked = words.map((w, rank) => ({ ...w, rank }));

  return (
    <Box
      role="img"
      aria-label={`${ariaLabel}: ${words
        .map((w) => `${w.text} (${w.count})`)
        .join(", ")}`}
      sx={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        alignContent: "center",
        columnGap: 3,
        rowGap: 1,
        height: "100%",
        p: 2,
      }}
    >
      {centreOut(ranked).map((w) => (
        <Tooltip
          key={w.text.toLowerCase()}
          title={`${w.text}: ${w.count} ${w.count === 1 ? unit[0] : unit[1]}`}
          arrow
        >
          <Typography
            component="span"
            sx={{
              fontSize: fontSize(w.count),
              fontWeight: w.rank < 3 ? 800 : 600,
              color: WORD_COLORS[w.rank % WORD_COLORS.length],
              lineHeight: 1.1,
              cursor: "default",
              whiteSpace: "nowrap",
              transition: "transform 0.15s",
              "&:hover": { transform: "scale(1.08)" },
            }}
          >
            {w.text}
          </Typography>
        </Tooltip>
      ))}
    </Box>
  );
};

// A titled card holding one word cloud; the Ghilly pages show these side by side.
export const WordCloudCard: React.FC<{
  title: string;
  description: string;
  icon: React.ReactNode;
  // Optional control shown at the right of the title row, e.g. a filter.
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, description, icon, action, children }) => (
  <Paper
    elevation={0}
    sx={{
      p: 2,
      borderRadius: 3,
      border: "1px solid #E7E3F1",
      boxShadow: "0 4px 24px rgba(0, 106, 113, 0.12)",
      background: "#ffffff",
      flex: "1 1 0",
      minWidth: 0,
      minHeight: 0,
      overflow: "auto",
      display: "flex",
      flexDirection: "column",
    }}
  >
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5, flex: "0 0 auto" }}>
      {icon}
      <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#2d2540" }}>
        {title}
      </Typography>
      {action && <Box sx={{ ml: "auto" }}>{action}</Box>}
    </Box>
    <Typography variant="body2" sx={{ color: "#6b7280", mb: 1, flex: "0 0 auto" }}>
      {description}
    </Typography>
    <Box sx={{ flex: "1 1 auto", minHeight: 0 }}>{children}</Box>
  </Paper>
);
export default WordCloud;
