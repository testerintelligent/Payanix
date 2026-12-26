import React, { useLayoutEffect, useRef, useState } from "react";
import { Box, Paper, Tooltip, Typography } from "@mui/material";

// Word cloud shared by the PRISM and Agal "Ghilly" pages.

// Word colours, cycled by rank so neighbouring words stay distinguishable.
const WORD_COLORS = ["#6846C6", "#4299e1", "#887bab", "#2d2540", "#00838f", "#8e44ad"];

const MIN_FONT = 14; // px, for the least frequent name, before fitting
const MAX_FONT = 56; // px, for the most frequent name, before fitting

// Bounds for the factor the font sizes are multiplied by so the cloud fits
// its card: words never shrink below 0.25x or grow beyond 1.6x.
const MIN_SCALE = 0.25;

// Only the most frequent words are drawn, so they stay readable in a small card.
const MAX_WORDS = 60;
const MAX_SCALE = 1.6;

// Finds the largest font scale at which the words fit inside the box without
// overflowing, by binary search. Sets the scale as the --wc-scale CSS
// variable on the box while measuring, and returns it.
const fitScale = (box: HTMLElement, content: HTMLElement): number => {
  const fits = (scale: number) => {
    box.style.setProperty("--wc-scale", String(scale));
    return (
      content.scrollHeight <= box.clientHeight + 1 && content.scrollWidth <= box.clientWidth + 1
    );
  };
  if (box.clientHeight === 0 || box.clientWidth === 0) return 1;
  if (fits(MAX_SCALE)) return MAX_SCALE;
  let lo = MIN_SCALE;
  let hi = MAX_SCALE;
  for (let i = 0; i < 10; i += 1) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  box.style.setProperty("--wc-scale", String(lo));
  return lo;
};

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
}> = ({ words: allWords, unit, emptyMessage, ariaLabel }) => {
  // buildWords returns the words most frequent first.
  const words = allWords.slice(0, MAX_WORDS);
  const boxRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  // Re-fit whenever the words change or the card is resized.
  useLayoutEffect(() => {
    const box = boxRef.current;
    const content = contentRef.current;
    if (!box || !content) return;
    const refit = () => setScale(fitScale(box, content));
    refit();
    const observer = new ResizeObserver(refit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [allWords]);

  if (words.length === 0) {
    return (
      <Box
        sx={{
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          color: "#94a3b8",
          px: 1,
        }}
      >
        <Typography variant="body2">{emptyMessage}</Typography>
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
      ref={boxRef}
      role="img"
      aria-label={`${ariaLabel}: ${words
        .map((w) => `${w.text} (${w.count})`)
        .join(", ")}`}
      style={{ "--wc-scale": scale } as React.CSSProperties}
      sx={{
        height: "100%",
        width: "100%",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Box
        ref={contentRef}
        sx={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          alignContent: "center",
          // Gaps shrink and grow with the words.
          columnGap: "calc(var(--wc-scale) * 18px)",
          rowGap: "calc(var(--wc-scale) * 6px)",
          maxWidth: "100%",
          p: 0.5,
          boxSizing: "border-box",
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
              fontSize: `calc(var(--wc-scale) * ${fontSize(w.count).toFixed(1)}px)`,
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
      p: 1.5,
      borderRadius: 3,
      border: "1px solid #E7E3F1",
      boxShadow: "0 4px 24px rgba(0, 106, 113, 0.12)",
      background: "#ffffff",
      flex: "1 1 0",
      minWidth: 0,
      minHeight: 0,
      // The cloud scales to fit, so the card itself never scrolls.
      overflow: "hidden",
      display: "flex",
      flexDirection: "column",
    }}
  >
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        columnGap: 1.5,
        rowGap: 0.75,
        mb: 0.75,
        flex: "0 0 auto",
      }}
    >
      {/* The title stays on one line and the description on at most two;
          longer text ends in "…" and shows in full on hover. */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0, flex: "1 1 200px" }}>
        <Box sx={{ display: "flex", flex: "0 0 auto" }}>{icon}</Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="subtitle1"
            noWrap
            title={title}
            sx={{ fontWeight: 700, color: "#2d2540", lineHeight: 1.25 }}
          >
            {title}
          </Typography>
          <Typography
            variant="caption"
            title={description}
            component="div"
            sx={{
              color: "#6b7280",
              lineHeight: 1.3,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {description}
          </Typography>
        </Box>
      </Box>
      {/* Moves under the title when the card is too narrow for both. */}
      {action && <Box sx={{ flex: "0 0 auto", maxWidth: "100%", ml: "auto" }}>{action}</Box>}
    </Box>
    <Box sx={{ flex: "1 1 auto", minHeight: 0 }}>{children}</Box>
  </Paper>
);
export default WordCloud;
