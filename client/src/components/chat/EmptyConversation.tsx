import { ConversationSurface, useChatTheme } from "../themes/ThemeProvider";
interface EmptyConversationProps {
  onNewChat: () => void;
}

export function EmptyConversation({ onNewChat }: EmptyConversationProps) {
  const {theme}=useChatTheme();
  return (
    <ConversationSurface empty>
      {theme.decorations && theme.art==="meadow" ? <img
        src="/sunny.svg"
        alt="Start a conversation"
        className="mb-5 h-28 w-28 object-contain"
      /> : <div className="theme-greeting" aria-hidden="true">✦</div>}
      <h2 className="text-[26px] font-extrabold text-[#203C39]">
        Who’s on your mind?
      </h2>
      <p className="mt-1.5 max-w-xs text-[13.5px] text-[#6D807C]">
        Pick a chat or say hello to someone new.
      </p>
      <button
        type="button"
        onClick={onNewChat}
        className="mt-4 rounded-full bg-[#DDF1E9] px-5 py-2 text-[13px] font-semibold text-[#1A655C] transition hover:bg-[#CBE9DE]"
      >
        Start a chat
      </button>
    </ConversationSurface>
  );
}
