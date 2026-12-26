import { IconButton, InputAdornment, TextField, type TextFieldProps } from "@mui/material";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import { COLORS } from "../theme";

// A password with a button to show it. The page holds `shown`, so signup's two
// passwords show and hide together; leave `onToggle` out of the second one.
export default function PasswordField({ shown, onToggle, ...props }: TextFieldProps & { shown: boolean; onToggle?: () => void }) {
  return (
    <TextField
      {...props}
      type={shown ? "text" : "password"}
      slotProps={{
        input: {
          endAdornment: onToggle && (
            <InputAdornment position="end">
              <IconButton
                edge="end"
                aria-label={shown ? "Hide password" : "Show password"}
                onClick={onToggle}
                onMouseDown={(e) => e.preventDefault()}
                sx={{ color: COLORS.muted }}
              >
                {shown ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
