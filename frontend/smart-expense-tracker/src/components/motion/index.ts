export { default as AnimatedNumber } from "./AnimatedNumber";
export { default as DialogSlideUp } from "./DialogSlideUp";
export { default as PageTransition } from "./PageTransition";
export { default as Reveal } from "./Reveal";

// Add/remove animation for lists (DESIGN.md §2 rule 3): MUI's documented pattern,
// using the TransitionGroup from react-transition-group (MUI's own dependency).
//   <TransitionGroup component={null}>
//     {rows.map((r) => <Collapse key={r.id}><Row … /></Collapse>)}
//   </TransitionGroup>
export { TransitionGroup } from "react-transition-group";
