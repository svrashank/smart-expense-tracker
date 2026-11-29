import type { SvgIconComponent } from "@mui/icons-material";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import StorefrontOutlinedIcon from "@mui/icons-material/StorefrontOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import type { AlertKind } from "../../api/types";

// One icon and a spoken label per alert kind (DESIGN.md §4.10 feature 6).
export const ALERT_KINDS: Record<AlertKind, { icon: SvgIconComponent; label: string }> = {
  possible_double_charge: { icon: ContentCopyOutlinedIcon, label: "Possible double charge" },
  unusual_amount: { icon: TrendingUpRoundedIcon, label: "Unusual amount" },
  large_new_merchant: { icon: StorefrontOutlinedIcon, label: "Large charge at a new place" },
  fee_charged: { icon: ReceiptLongOutlinedIcon, label: "Fee" },
};
