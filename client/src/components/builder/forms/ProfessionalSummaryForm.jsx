/**
 * Builder section: professional summary (resume field `professional_summary`).
 * A single textarea with a word counter and an AI "enhance" action that
 * rewrites the current draft. On a fresher resume the same field is the
 * career objective, with matching wording and AI prompt. `read()` returns the
 * latest text, for checking it after the AI request. Rendered by ResumeBuilder.
 */
import { useId, useState } from "react";
import toast from "react-hot-toast";
import api, { errorMessage } from "../../../configs/api";
import { AiButton, SectionHeader } from "../FormParts";
import { actionToast } from "../listHelpers";

const ProfessionalSummaryForm = ({ data, onChange, read, fresher }) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const id = useId();
  const name = fresher ? "Objective" : "Summary";

  // Replaces the draft with the AI's improved version (still unsaved until the
  // resume is saved) — but only if the draft still reads exactly as sent, so
  // text typed during the request is never lost. The success toast offers Undo.
  const generateSummary = async () => {
    const sent = data || "";
    try {
      setIsGenerating(true);
      const { data: res } = await api.post("/api/ai/enhance-pro-sum", {
        userContent: fresher ? `improve my career objective "${sent}"` : `enhance my professional summary "${sent}"`,
        resumeType: fresher ? "fresher" : "standard",
      });
      const improved = res.enhancedContent;
      const latest = () => (read ? read() : data) || "";
      // Apply `to` only while the text still equals `from`.
      const replace = (from, to) => onChange((current) => ((current || "") === from ? to : current));

      if (latest() === sent) {
        replace(sent, improved);
        actionToast(
          `${name} enhanced`,
          "Undo",
          () => {
            if (latest() === improved) replace(improved, sent);
            else toast.error(`Can't undo: the ${name.toLowerCase()} was edited since.`);
          },
          { variant: "success", duration: 8000 },
        );
      } else {
        actionToast(
          `You edited the ${name.toLowerCase()} while the AI was working, so your text was kept.`,
          "Use AI version",
          () => onChange(improved),
          { duration: 10000 },
        );
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsGenerating(false);
    }
  };

  // Counter turns red above 80 words, a nudge to keep the summary short.
  const words = (data || "").trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <SectionHeader
        title={fresher ? "Career Objective" : "Professional Summary"}
        description={
          fresher
            ? "Two sentences: the role you're aiming for, your education, and what you bring."
            : "Two or three sentences that make a recruiter keep reading."
        }
        action={<AiButton onClick={generateSummary} loading={isGenerating} disabled={!data?.trim()} title={!data?.trim() ? "Write a draft first" : undefined} />}
      />

      <div>
        <label htmlFor={id} className="sr-only">
          {fresher ? "Career objective" : "Professional summary"}
        </label>
        <textarea
          id={id}
          value={data || ""}
          onChange={(e) => onChange(e.target.value)}
          rows={8}
          className="field"
          aria-describedby={`${id}-tip`}
          placeholder={
            fresher
              ? "e.g. Final-year B.Tech Computer Science student seeking a software developer role, with hands-on React and Node.js projects…"
              : "Write a compelling summary highlighting your strengths, experience and the role you're aiming for…"
          }
        />
        <div className="mt-2 flex justify-between gap-3 text-xs text-bone-700">
          <span id={`${id}-tip`}>
            {fresher
              ? "Tip: name the role you want, then your strongest project or skill."
              : "Tip: lead with your title and years of experience, then one standout achievement."}
          </span>
          <span className={`shrink-0 ${words > 80 ? "text-accent-300" : ""}`}>{words} words</span>
        </div>
      </div>
    </div>
  );
};

export default ProfessionalSummaryForm;
