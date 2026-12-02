/**
 * Fictional demo resume rendered through the real templates for marketing
 * previews: the landing-page Hero and TemplatesShowcase, and the product panel
 * beside the Login form — and the "start from a finished example" option in
 * an empty Workspace, which saves a copy to the user's account.
 */
export const SAMPLE_RESUME = {
  title: "Sample",
  template: "classic",
  accent_color: "#7a1a28",
  font_family: "inter",
  professional_summary:
    "Full-stack engineer with 4+ years building data-heavy web products in React and Node.js. Led the redesign of a billing platform used by 40k customers, cutting support tickets by 31%.",
  personal_info: {
    full_name: "Alex Morgan",
    profession: "Senior Software Engineer",
    email: "alex.morgan@example.com",
    phone: "+1 555 0142",
    location: "Edinburgh, UK",
    linkedin: "linkedin.com/in/alexmorgan",
    github: "github.com/alexmorgan",
    website: "",
    image: "",
  },
  experience: [
    {
      company: "Northwind Labs",
      position: "Senior Software Engineer",
      start_date: "2023-02",
      end_date: "",
      is_current: true,
      description:
        "Led a 5-person team rebuilding the billing dashboard in React and TypeScript.\nIntroduced contract testing that reduced production incidents by 40%.",
    },
    {
      company: "Brightline",
      position: "Software Engineer",
      start_date: "2021-01",
      end_date: "2023-01",
      is_current: false,
      description:
        "Built REST and GraphQL APIs in Node.js serving 2M requests per day.\nMigrated legacy jobs to a queue-based architecture.",
    },
  ],
  project: [
    {
      name: "Ledger Lens",
      type: "Open Source",
      description: "Visual explorer for double-entry accounting data, 1.2k GitHub stars.",
      link: "",
    },
  ],
  education: [
    {
      institution: "University of Edinburgh",
      degree: "BSc",
      field: "Computer Science",
      graduation_date: "2020-06",
      gpa: "",
    },
  ],
  skills: ["React", "TypeScript", "Node.js", "PostgreSQL", "AWS", "System Design"],
  certification: [],
  achievements: ["Speaker at JSConf EU 2024: “Testing billing systems without fear”"],
  links: [{ label: "Portfolio", url: "alexmorgan.dev" }],
  resume_type: "standard",
};
