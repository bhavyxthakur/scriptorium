/**
 * Resume model — one resume document per resume a user builds.
 *
 * Field names use snake_case because the client reads and writes them directly
 * (and the AI import prompt in aiController mirrors this shape).
 */
import mongoose from "mongoose";

const ResumeSchema = new mongoose.Schema(
  {
    // --- Ownership & organisation ---
    // Owner; every authenticated resume query is scoped by this field.
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    // Folder the resume is filed under; null = unfiled.
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Folder",
      default: null,
    },
    title: { type: String, default: "Untitled Resume", trim: true, maxlength: 120 },
    // When true, anyone with the link can view it via GET /api/resumes/public/:resumeId.
    public: { type: Boolean, default: false },
    // "fresher" (students / recent graduates) changes the builder's section order
    // and labels, the summary heading ("Career Objective") and the AI prompts.
    resume_type: { type: String, enum: ["standard", "fresher"], default: "standard" },

    // --- Design settings (rendered by the client) ---
    // Id of the client-side template used to render the resume.
    template: { type: String, default: "classic" },
    // Hex colour used for headings/highlights in the chosen template.
    accent_color: {
      type: String,
      default: "#3b82f6",
      match: /^#([0-9a-f]{3}|[0-9a-f]{6})$/i,
    },
    // Id of the font the template is rendered with.
    font_family: { type: String, default: "inter" },

    // --- Content ---
    professional_summary: { type: String, default: "" },
    skills: [{ type: String }],
    // Achievements, awards and activities — one line each (useful for freshers).
    achievements: [{ type: String }],
    // Extra labelled hyperlinks shown with the contact details (portfolio, LeetCode, Behance, …).
    links: [
      {
        label: { type: String },
        url: { type: String },
      },
    ],
    personal_info: {
      // Profile-photo URL (uploaded to ImageKit by PUT /api/resumes/update).
      image: { type: String, default: "" },
      full_name: { type: String, default: "" },
      profession: { type: String, default: "" },
      email: { type: String, default: "" },
      phone: { type: String, default: "" },
      location: { type: String, default: "" },
      linkedin: { type: String, default: "" },
      github: { type: String, default: "" },
      website: { type: String, default: "" },
    },
    // Dates are free-form strings as entered in the builder; is_current means "to present".
    experience: [
      {
        company: { type: String },
        position: { type: String },
        start_date: { type: String },
        end_date: { type: String },
        description: { type: String },
        is_current: { type: Boolean },
      },
    ],
    project: [
      {
        name: { type: String },
        type: { type: String },
        description: { type: String },
        link: { type: String },
      },
    ],
    education: [
      {
        institution: { type: String },
        degree: { type: String },
        field: { type: String },
        graduation_date: { type: String },
        gpa: { type: String },
      },
    ],
    certification: [
      {
        certificate_name: { type: String },
        description: { type: String },
        issuer: { type: String },
        // Stored as a real Date (unlike the other sections' string dates).
        issue_date: { type: Date },
        credential_url: { type: String },
      },
    ],
  },
  // minimize: false keeps empty objects (e.g. an empty personal_info) in saved documents.
  { timestamps: true, minimize: false }
);

// The workspace list (GET /api/users/resumes) reads a user's resumes newest first.
ResumeSchema.index({ userId: 1, updatedAt: -1 });

const Resume = mongoose.model("Resume", ResumeSchema);

export default Resume;
