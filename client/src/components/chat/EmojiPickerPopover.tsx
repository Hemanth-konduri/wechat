import { Search } from "lucide-react";
import { useMemo, useState } from "react";

interface EmojiEntry {
  char: string;
  keywords: string;
}

interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emojis: EmojiEntry[];
}

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: "smileys",
    label: "Smileys",
    icon: "😀",
    emojis: [
      { char: "😀", keywords: "grinning happy smile" },
      { char: "😃", keywords: "smiley happy joy" },
      { char: "😄", keywords: "smile laugh happy" },
      { char: "😁", keywords: "grin teeth happy" },
      { char: "😆", keywords: "laughing haha xd" },
      { char: "😅", keywords: "sweat nervous laugh" },
      { char: "🤣", keywords: "rofl laughing crying" },
      { char: "😂", keywords: "joy tears laugh" },
      { char: "🙂", keywords: "slightly smiling" },
      { char: "🙃", keywords: "upside down" },
      { char: "😉", keywords: "wink" },
      { char: "😊", keywords: "blush smile warm" },
      { char: "😇", keywords: "angel halo innocent" },
      { char: "🥰", keywords: "love hearts smiling" },
      { char: "😍", keywords: "heart eyes love" },
      { char: "🤩", keywords: "star struck excited" },
      { char: "😘", keywords: "kiss blow love" },
      { char: "😗", keywords: "kissing" },
      { char: "😚", keywords: "kissing closed eyes" },
      { char: "😋", keywords: "yum delicious" },
      { char: "😛", keywords: "tongue playful" },
      { char: "😜", keywords: "wink tongue crazy" },
      { char: "🤪", keywords: "zany goofy" },
      { char: "😝", keywords: "squinting tongue" },
      { char: "🤑", keywords: "money rich" },
      { char: "🤗", keywords: "hug warm" },
      { char: "🤭", keywords: "giggle oops" },
      { char: "🤫", keywords: "shh quiet secret" },
      { char: "🤔", keywords: "thinking hmm" },
      { char: "🤐", keywords: "zipper mouth quiet" },
      { char: "🤨", keywords: "raised eyebrow skeptical" },
      { char: "😐", keywords: "neutral blank" },
      { char: "😑", keywords: "expressionless" },
      { char: "😶", keywords: "no mouth silent" },
      { char: "😏", keywords: "smirk" },
      { char: "😒", keywords: "unamused" },
      { char: "🙄", keywords: "eye roll" },
      { char: "😬", keywords: "grimace awkward" },
      { char: "😌", keywords: "relieved calm" },
      { char: "😔", keywords: "pensive sad" },
      { char: "😪", keywords: "sleepy" },
      { char: "😴", keywords: "sleeping zzz" },
      { char: "😷", keywords: "mask sick" },
      { char: "🤒", keywords: "thermometer sick" },
      { char: "🤕", keywords: "bandage hurt" },
      { char: "🤢", keywords: "nauseated sick" },
      { char: "🤮", keywords: "vomit" },
      { char: "🤧", keywords: "sneeze" },
      { char: "🥵", keywords: "hot sweating" },
      { char: "🥶", keywords: "cold freezing" },
      { char: "🥴", keywords: "woozy dizzy" },
      { char: "😵", keywords: "dizzy" },
      { char: "🤯", keywords: "mind blown" },
      { char: "🤠", keywords: "cowboy" },
      { char: "🥳", keywords: "party celebrate" },
      { char: "😎", keywords: "cool sunglasses" },
      { char: "🤓", keywords: "nerd glasses" },
      { char: "🧐", keywords: "monocle inspect" },
      { char: "😕", keywords: "confused" },
      { char: "😟", keywords: "worried" },
      { char: "🙁", keywords: "frown sad" },
      { char: "😮", keywords: "open mouth surprised" },
      { char: "😯", keywords: "hushed" },
      { char: "😲", keywords: "astonished shocked" },
      { char: "😳", keywords: "flushed embarrassed" },
      { char: "🥺", keywords: "pleading puppy eyes" },
      { char: "😦", keywords: "frowning" },
      { char: "😨", keywords: "fearful scared" },
      { char: "😰", keywords: "anxious sweat" },
      { char: "😥", keywords: "sad relieved" },
      { char: "😢", keywords: "crying tear sad" },
      { char: "😭", keywords: "loudly crying sob" },
      { char: "😱", keywords: "scream shocked" },
      { char: "😖", keywords: "confounded" },
      { char: "😣", keywords: "persevere" },
      { char: "😞", keywords: "disappointed" },
      { char: "😓", keywords: "downcast sweat" },
      { char: "😩", keywords: "weary tired" },
      { char: "😫", keywords: "tired" },
      { char: "😤", keywords: "triumph huff" },
      { char: "😡", keywords: "angry rage mad" },
      { char: "😠", keywords: "angry mad" },
      { char: "🤬", keywords: "cursing" },
      { char: "😈", keywords: "devil smiling" },
      { char: "💀", keywords: "skull dead" },
      { char: "💩", keywords: "poop" },
      { char: "🤡", keywords: "clown" },
      { char: "👻", keywords: "ghost boo" },
      { char: "👽", keywords: "alien" },
      { char: "🤖", keywords: "robot" },
    ],
  },
  {
    id: "gestures",
    label: "Gestures",
    icon: "👍",
    emojis: [
      { char: "👍", keywords: "thumbs up yes ok" },
      { char: "👎", keywords: "thumbs down no" },
      { char: "👌", keywords: "ok hand perfect" },
      { char: "🤌", keywords: "pinched fingers" },
      { char: "✌️", keywords: "peace victory" },
      { char: "🤞", keywords: "crossed fingers luck" },
      { char: "🤟", keywords: "love you" },
      { char: "🤘", keywords: "rock on" },
      { char: "🤙", keywords: "call me shaka" },
      { char: "👈", keywords: "point left" },
      { char: "👉", keywords: "point right" },
      { char: "👆", keywords: "point up" },
      { char: "👇", keywords: "point down" },
      { char: "☝️", keywords: "index up" },
      { char: "👋", keywords: "wave hello bye" },
      { char: "🤚", keywords: "raised back hand" },
      { char: "🖐️", keywords: "hand splayed" },
      { char: "✋", keywords: "stop high five" },
      { char: "👏", keywords: "clap applause" },
      { char: "🙌", keywords: "raising hands hooray" },
      { char: "👐", keywords: "open hands" },
      { char: "🤲", keywords: "palms up" },
      { char: "🤝", keywords: "handshake deal" },
      { char: "🙏", keywords: "pray please thanks namaste" },
      { char: "✍️", keywords: "writing" },
      { char: "💪", keywords: "muscle strong flex" },
      { char: "🫶", keywords: "heart hands love" },
      { char: "👀", keywords: "eyes look" },
      { char: "🧠", keywords: "brain smart" },
    ],
  },
  {
    id: "hearts",
    label: "Hearts & Symbols",
    icon: "❤️",
    emojis: [
      { char: "❤️", keywords: "red heart love" },
      { char: "🧡", keywords: "orange heart" },
      { char: "💛", keywords: "yellow heart" },
      { char: "💚", keywords: "green heart" },
      { char: "💙", keywords: "blue heart" },
      { char: "💜", keywords: "purple heart" },
      { char: "🖤", keywords: "black heart" },
      { char: "🤍", keywords: "white heart" },
      { char: "🤎", keywords: "brown heart" },
      { char: "💔", keywords: "broken heart" },
      { char: "❣️", keywords: "heart exclamation" },
      { char: "💕", keywords: "two hearts" },
      { char: "💞", keywords: "revolving hearts" },
      { char: "💓", keywords: "beating heart" },
      { char: "💗", keywords: "growing heart" },
      { char: "💖", keywords: "sparkling heart" },
      { char: "💘", keywords: "cupid arrow heart" },
      { char: "💝", keywords: "gift heart" },
      { char: "✨", keywords: "sparkles stars magic" },
      { char: "⭐", keywords: "star" },
      { char: "🌟", keywords: "glowing star" },
      { char: "💫", keywords: "dizzy star" },
      { char: "🔥", keywords: "fire lit hot" },
      { char: "💥", keywords: "boom explosion" },
      { char: "💯", keywords: "100 hundred perfect" },
      { char: "✅", keywords: "check done yes" },
      { char: "❌", keywords: "cross no wrong" },
      { char: "❓", keywords: "question" },
      { char: "❗", keywords: "exclamation" },
      { char: "💬", keywords: "speech bubble" },
    ],
  },
  {
    id: "animals",
    label: "Animals & Nature",
    icon: "🐶",
    emojis: [
      { char: "🐶", keywords: "dog puppy" },
      { char: "🐱", keywords: "cat kitty" },
      { char: "🐭", keywords: "mouse" },
      { char: "🐹", keywords: "hamster" },
      { char: "🐰", keywords: "rabbit bunny" },
      { char: "🦊", keywords: "fox" },
      { char: "🐻", keywords: "bear" },
      { char: "🐼", keywords: "panda" },
      { char: "🐨", keywords: "koala" },
      { char: "🐯", keywords: "tiger" },
      { char: "🦁", keywords: "lion" },
      { char: "🐮", keywords: "cow" },
      { char: "🐷", keywords: "pig" },
      { char: "🐸", keywords: "frog" },
      { char: "🐵", keywords: "monkey" },
      { char: "🙈", keywords: "see no evil monkey" },
      { char: "🙉", keywords: "hear no evil" },
      { char: "🙊", keywords: "speak no evil" },
      { char: "🐔", keywords: "chicken" },
      { char: "🐧", keywords: "penguin" },
      { char: "🐦", keywords: "bird" },
      { char: "🦆", keywords: "duck" },
      { char: "🦅", keywords: "eagle" },
      { char: "🦉", keywords: "owl" },
      { char: "🦋", keywords: "butterfly" },
      { char: "🐝", keywords: "bee" },
      { char: "🐢", keywords: "turtle" },
      { char: "🐬", keywords: "dolphin" },
      { char: "🐳", keywords: "whale" },
      { char: "🌸", keywords: "cherry blossom flower" },
      { char: "🌹", keywords: "rose flower" },
      { char: "🌻", keywords: "sunflower" },
      { char: "🌴", keywords: "palm tree" },
      { char: "🌈", keywords: "rainbow" },
      { char: "☀️", keywords: "sun sunny" },
      { char: "🌙", keywords: "moon night" },
    ],
  },
  {
    id: "food",
    label: "Food & Drink",
    icon: "🍕",
    emojis: [
      { char: "🍎", keywords: "apple" },
      { char: "🍊", keywords: "orange" },
      { char: "🍋", keywords: "lemon" },
      { char: "🍌", keywords: "banana" },
      { char: "🍉", keywords: "watermelon" },
      { char: "🍇", keywords: "grapes" },
      { char: "🍓", keywords: "strawberry" },
      { char: "🍒", keywords: "cherries" },
      { char: "🥑", keywords: "avocado" },
      { char: "🍔", keywords: "burger" },
      { char: "🍟", keywords: "fries" },
      { char: "🍕", keywords: "pizza" },
      { char: "🌮", keywords: "taco" },
      { char: "🍣", keywords: "sushi" },
      { char: "🍜", keywords: "noodles ramen" },
      { char: "🍝", keywords: "pasta" },
      { char: "🍦", keywords: "ice cream" },
      { char: "🍩", keywords: "donut" },
      { char: "🍪", keywords: "cookie" },
      { char: "🎂", keywords: "birthday cake" },
      { char: "🍰", keywords: "cake" },
      { char: "🍫", keywords: "chocolate" },
      { char: "🍿", keywords: "popcorn" },
      { char: "☕", keywords: "coffee tea" },
      { char: "🍵", keywords: "tea matcha" },
      { char: "🥤", keywords: "soda drink" },
      { char: "🍺", keywords: "beer" },
      { char: "🍷", keywords: "wine" },
      { char: "🥂", keywords: "cheers champagne" },
    ],
  },
  {
    id: "activities",
    label: "Activities",
    icon: "🎉",
    emojis: [
      { char: "🎉", keywords: "party popper celebrate" },
      { char: "🎊", keywords: "confetti" },
      { char: "🎈", keywords: "balloon" },
      { char: "🎁", keywords: "gift present" },
      { char: "🏆", keywords: "trophy win" },
      { char: "🥇", keywords: "gold medal first" },
      { char: "⚽", keywords: "soccer football" },
      { char: "🏀", keywords: "basketball" },
      { char: "🏈", keywords: "football" },
      { char: "🎾", keywords: "tennis" },
      { char: "🏏", keywords: "cricket" },
      { char: "🎮", keywords: "gaming controller" },
      { char: "🎲", keywords: "dice game" },
      { char: "🎯", keywords: "target bullseye" },
      { char: "🎵", keywords: "music note" },
      { char: "🎶", keywords: "music notes" },
      { char: "🎤", keywords: "microphone sing" },
      { char: "🎧", keywords: "headphones" },
      { char: "🎸", keywords: "guitar" },
      { char: "🎬", keywords: "movie clapper" },
      { char: "🎨", keywords: "art palette" },
    ],
  },
  {
    id: "travel",
    label: "Travel & Objects",
    icon: "🚀",
    emojis: [
      { char: "🚀", keywords: "rocket launch space" },
      { char: "✈️", keywords: "airplane flight travel" },
      { char: "🚗", keywords: "car drive" },
      { char: "🚕", keywords: "taxi" },
      { char: "🚆", keywords: "train" },
      { char: "🚲", keywords: "bicycle bike" },
      { char: "🏠", keywords: "house home" },
      { char: "🏢", keywords: "office building" },
      { char: "🌍", keywords: "earth globe world" },
      { char: "⏰", keywords: "alarm clock time" },
      { char: "📅", keywords: "calendar date" },
      { char: "📱", keywords: "phone mobile" },
      { char: "💻", keywords: "laptop computer" },
      { char: "📷", keywords: "camera photo" },
      { char: "💡", keywords: "light bulb idea" },
      { char: "📚", keywords: "books study" },
      { char: "📝", keywords: "memo note" },
      { char: "📌", keywords: "pin" },
      { char: "🔔", keywords: "bell notification" },
      { char: "💰", keywords: "money bag" },
      { char: "💎", keywords: "gem diamond" },
    ],
  },
];

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
}

export function EmojiPickerPopover({ onSelect }: EmojiPickerPopoverProps) {
  const [activeCategory, setActiveCategory] = useState("smileys");
  const [search, setSearch] = useState("");

  const displayedEmojis = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) {
      return EMOJI_CATEGORIES.flatMap((cat) => cat.emojis).filter((item) =>
        item.keywords.includes(q)
      );
    }
    return (
      EMOJI_CATEGORIES.find((c) => c.id === activeCategory)?.emojis ??
      EMOJI_CATEGORIES[0].emojis
    );
  }, [activeCategory, search]);

  return (
    <div className="menu-pop absolute bottom-12 right-0 z-40 flex w-[300px] flex-col overflow-hidden rounded-2xl border border-[#E6E6EB] bg-white shadow-[0_12px_32px_rgba(29,29,34,0.12)] sm:w-[320px]">
      {/* Search bar */}
      <div className="border-b border-[#F0F0F4] p-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#85858F]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search emojis..."
            className="h-8 w-full rounded-lg bg-[#F5F5F7] pl-8 pr-3 text-[12.5px] text-[#1D1D22] placeholder-[#85858F] focus:outline-none"
          />
        </div>
      </div>

      {/* Category tabs */}
      {!search.trim() && (
        <div className="flex items-center justify-between border-b border-[#F0F0F4] px-2 py-1.5">
          {EMOJI_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              title={cat.label}
              aria-label={cat.label}
              className={`flex h-7 w-7 items-center justify-center rounded-lg text-[15px] transition ${
                activeCategory === cat.id
                  ? "bg-[#F1EBFF]"
                  : "hover:bg-[#F5F5F7]"
              }`}
            >
              {cat.icon}
            </button>
          ))}
        </div>
      )}

      {/* Emoji grid */}
      <div className="h-[210px] overflow-y-auto p-2 thin-scroll">
        {displayedEmojis.length === 0 ? (
          <p className="py-10 text-center text-[12px] text-[#85858F]">
            No emojis found
          </p>
        ) : (
          <div className="grid grid-cols-8 gap-0.5">
            {displayedEmojis.map((item) => (
              <button
                key={item.char}
                type="button"
                onClick={() => onSelect(item.char)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[19px] transition hover:bg-[#F1EBFF]"
              >
                {item.char}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
