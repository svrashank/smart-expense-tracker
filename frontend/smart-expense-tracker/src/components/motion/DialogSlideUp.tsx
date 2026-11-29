import { Slide, type SlideProps } from "@mui/material";

// Transition for full-screen dialogs on phones: the sheet slides up from the
// bottom edge (and back down on close) using the theme's dialog durations.
//   <Dialog fullScreen slots={{ transition: fullScreen ? DialogSlideUp : undefined }} />
export default function DialogSlideUp(props: SlideProps) {
  return <Slide {...props} direction="up" />;
}
