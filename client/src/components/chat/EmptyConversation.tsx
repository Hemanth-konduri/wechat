import { MessageSquare } from "lucide-react";

interface EmptyConversationProps {
  onNewChat: () => void;
}

export function EmptyConversation({ onNewChat }: EmptyConversationProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-white px-6 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F1EBFF] text-[#8B5CF6]">
        <MessageSquare className="h-5 w-5" strokeWidth={1.9} />
      </div>
      <h2 className="text-[16px] font-semibold text-[#1D1D22]">
        Select a conversation
      </h2>
      <p className="mt-1 max-w-xs text-[13px] text-[#85858F]">
        Choose a contact or group from the sidebar to read and send messages.
      </p>
      <button
        type="button"
        onClick={onNewChat}
        className="mt-3 text-[13px] font-medium text-[#7C4DFF] transition hover:text-[#8B5CF6] hover:underline"
      >
        Start a new conversation
      </button>
    </div>
  );
}
