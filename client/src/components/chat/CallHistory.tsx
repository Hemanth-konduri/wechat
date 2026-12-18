import { Phone, Video, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { CallRecord } from "../../types/chat";
import type { ChatMessageItem } from "./chatTypes";

export function callItem(row: CallRecord, me: string): ChatMessageItem {
  const own = row.caller === me;
  const type = row.mediaType === "audio" ? "voice call" : "video call";
  const title = row.outcome === "missed" && !own ? "Missed " + type :
    (own ? "Outgoing " : "Incoming ") + type;
  return {
    id: row.id, clientMsgId:row.id, conversationId:row.conversationId, senderId:row.caller,
    senderUsername:"", senderDisplayName:"", kind:"system", createdAt:row.createdAt,
    callRecord:row, decryptedText:title, ciphertext:"", wrappedKey:null, keyEpoch:1, mediaBlobId:null,
    replyToId:null, editedAt:null, deletedAt:null, expiresAt:row.expiresAt, reactions:[],
    isStarred:false, isPinned:false, deliveredCount:0, readCount:0, decryptionError:false, decryptedReactions:[],
  };
}

export function CallHistory({row, own, title, time}: {
  row: CallRecord; own: boolean; title: string; time: string;
}) {
  const Icon = row.mediaType === "audio" ? Phone : Video;
  const Arrow = own ? ArrowUpRight : ArrowDownLeft;
  const connected = row.outcome === "connected";
  const duration = [Math.floor(row.seconds / 3600), Math.floor(row.seconds / 60) % 60, row.seconds % 60]
    .slice(row.seconds >= 3600 ? 0 : 1).map(n => String(n).padStart(2,"0")).join(":");
  const detail = connected ? duration : row.outcome === "declined" ? "Declined"
    : row.outcome === "busy" ? "Busy" : row.outcome === "failed" ? "Couldn’t connect"
    : own ? "No answer" : "";
  return <div className={"flex " + (own ? "justify-end" : "justify-start")}>
    <div className={"flex items-center gap-3 rounded-[22px] px-4 py-3 text-[#224a45] shadow-sm " +
      (own ? "rounded-br-md bg-[#e1f5eb]" : "rounded-bl-md bg-[#fffdfa]")}>
      <span className={"grid h-10 w-10 place-items-center rounded-full " +
        (connected ? "bg-[#c8eade] text-[#196054]" : "bg-[#ffe4db] text-[#a03e32]")}>
        <Icon size={19}/>
      </span>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <div className="mt-0.5 flex items-center gap-1 text-xs tabular-nums">
          <Arrow size={14} className={connected ? "text-[#26756b]" : "text-[#b54b39]"}/>
          {detail && <span>{detail} · </span>}<time dateTime={row.createdAt}>{time}</time>
        </div>
      </div>
    </div>
  </div>;
}
