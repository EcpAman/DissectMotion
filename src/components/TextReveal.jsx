import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export const storyBlocks = [
  {
    eyebrow: "01 / Origin",
    title: "The Art of Mechanical Time",
    subtitle: "Precision crafted for every second.",
  },
  {
    eyebrow: "02 / Kinetics",
    title: "Engineered in Motion",
    subtitle: "Every component reveals its purpose.",
  },
  {
    eyebrow: "03 / Anatomy",
    title: "Disassembled Beauty",
    subtitle: "A technical story told frame by frame.",
  },
  {
    eyebrow: "04 / Endurance",
    title: "Crafted to Last",
    subtitle: "Premium materials. Perfect alignment.",
  },
  {
    eyebrow: "05 / Legacy",
    title: "Built Beyond Time",
    subtitle: "Scroll. Explore. Experience.",
  },
];

export default function TextReveal({ sectionRef, blocks = storyBlocks }) {
  const copyRefs = useRef([]);

  useEffect(() => {
    const section = sectionRef.current;

    if (!section) {
      return undefined;
    }

    const ctx = gsap.context(() => {
      const timeline = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom bottom",
          scrub: true,
          invalidateOnRefresh: true,
        },
      });

      const segment = 1 / blocks.length;

      copyRefs.current.forEach((node, index) => {
        if (!node) {
          return;
        }

        const isLast = index === blocks.length - 1;
        const start = index * segment;
        const fadeIn = 0.045;
        const hold = isLast ? segment - fadeIn : segment * 0.5;
        const fadeOut = isLast ? 0 : 0.045;

        gsap.set(node, {
          autoAlpha: 0,
          y: 34,
          filter: "blur(8px)",
        });

        timeline.to(
          node,
          {
            autoAlpha: 1,
            y: 0,
            filter: "blur(0px)",
            duration: fadeIn,
            ease: "power3.out",
          },
          start,
        );

        timeline.to(
          node,
          {
            autoAlpha: 1,
            y: -10,
            duration: hold,
          },
          start + fadeIn,
        );

        if (fadeOut > 0) {
          timeline.to(
            node,
            {
              autoAlpha: 0,
              y: -36,
              filter: "blur(8px)",
              duration: fadeOut,
              ease: "power3.in",
            },
            start + fadeIn + hold,
          );
        }
      });
    }, section);

    ScrollTrigger.refresh();

    return () => ctx.revert();
  }, [blocks, sectionRef]);

  return (
    <div className="text-reveal-layer">
      <div className="text-reveal-inner">
        {blocks.map((block, index) => (
          <article className="copy-panel" key={block.title}>
            <div
              className="copy-motion"
              ref={(node) => {
                copyRefs.current[index] = node;
              }}
            >
              <span className="copy-step">{block.eyebrow}</span>
              <h1>{block.title}</h1>
              <p>{block.subtitle}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
