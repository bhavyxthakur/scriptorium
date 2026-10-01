/**
 * Builder section: professional summary (resume field `professional_summary`).
 * A single textarea with a word counter and an AI "enhance" action that
 * rewrites the current draft. On a fresher resume the same field is the
 * career objective, with matching wording and AI prompt. Rendered by ResumeBuilder.
 */
import { useState } from "react";
import toast from "react-hot-toast";
import api, { errorMessage } from "../../../configs/api";
import { AiButton, SectionHeader } from "../FormParts";

const ProfessionalSummaryForm = ({ data, onChange, fresher }) => {
  const [isGenerating, setIsGenerating] = useState(false);

  // Replaces the draft with the AI's improved version (still unsaved until the resume is saved).
  const generateSummary = async () => {
    try {
      setIsGenerating(true);
      const { data: res } = await api.post("/api/ai/enhance-pro-sum", {
        userContent: fresher ? `improve my career objective "${data}"` : `enhance my professional summary "${data}"`,
        resumeType: fresher ? "fresher" : "standard",
      });
      onChange(res.enhancedContent);
      toast.success(fresher ? "Objective enhanced" : "Summary enhanced");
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
        <textarea
          value={data || ""}
          onChange={(e) => onChange(e.target.value)}
          rows={8}
          className="field"
          placeholder={
            fresher
              ? "e.g. Final-year B.Tech Computer Science student seeking a software developer role, with hands-on React and Node.js projects…"
              : "Write a compelling summary highlighting your strengths, experience and the role you're aiming for…"
          }
        />
        <div className="mt-2 flex justify-between text-xs text-bone-700">
          <span>
            {fresher
              ? "Tip: name the role you want, then your strongest project or skill."
              : "Tip: lead with your title and years of experience, then one standout achievement."}
          </span>
          <span className={words > 80 ? "text-accent-300" : ""}>{words} words</span>
        </div>
      </div>
    </div>
  );
};

export default ProfessionalSummaryForm;
