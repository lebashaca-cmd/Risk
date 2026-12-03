import { CategoryMetadata } from "@/types/commands";
import { HiSquares2X2 } from "react-icons/hi2";
import {
  IoChatbubbles, IoColorWand, IoCash, IoDocumentText, IoHappy, IoInformationCircle, IoMusicalNotes, IoPeople,
  IoRibbon, IoSearch, IoSparkles, IoStar, IoTicket, IoTrendingUp, IoHandRight, IoShieldCheckmark, IoHeadset,
} from "react-icons/io5";

const cls = "w-4 h-4";

// Names match the categories in data/risk-commands.json (run scripts/import_docs.py to refresh it).
export const categories: CategoryMetadata[] = [
  { name: "All", icon: <HiSquares2X2 className={cls} /> },
  { name: "Info", icon: <IoInformationCircle className={cls} /> },
  { name: "Moderation", icon: <IoShieldCheckmark className={cls} /> },
  { name: "Utility", icon: <IoColorWand className={cls} /> },
  { name: "Fun", icon: <IoHappy className={cls} /> },
  { name: "Economy", icon: <IoCash className={cls} /> },
  { name: "Levels", icon: <IoTrendingUp className={cls} /> },
  { name: "Community", icon: <IoPeople className={cls} /> },
  { name: "Tickets", icon: <IoTicket className={cls} /> },
  { name: "Server logs", icon: <IoDocumentText className={cls} /> },
  { name: "Welcome", icon: <IoHandRight className={cls} /> },
  { name: "AI", icon: <IoSparkles className={cls} /> },
  { name: "Lookups", icon: <IoSearch className={cls} /> },
  { name: "Music", icon: <IoMusicalNotes className={cls} /> },
  { name: "Music Panel", icon: <IoHeadset className={cls} /> },
  { name: "VIP", icon: <IoStar className={cls} /> },
];
