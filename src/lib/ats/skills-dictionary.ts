// Curated skills dictionary with synonyms. Not exhaustive but covers most tech/business roles.
// Each entry: canonical -> synonyms/variants (all lowercase, exact word/phrase match)

export type SkillCategory = "hard" | "soft" | "tool" | "certification" | "education";

export interface SkillEntry {
  canonical: string;
  category: SkillCategory;
  synonyms: string[];
}

export const SKILLS: SkillEntry[] = [
  // Programming languages
  { canonical: "JavaScript", category: "hard", synonyms: ["javascript", "js", "ecmascript", "es6", "es2015"] },
  { canonical: "TypeScript", category: "hard", synonyms: ["typescript", "ts"] },
  { canonical: "Python", category: "hard", synonyms: ["python", "python3", "py"] },
  { canonical: "Java", category: "hard", synonyms: ["java"] },
  { canonical: "C++", category: "hard", synonyms: ["c++", "cpp", "cplusplus"] },
  { canonical: "C#", category: "hard", synonyms: ["c#", "csharp", ".net", "dotnet"] },
  { canonical: "Go", category: "hard", synonyms: ["golang", "go language"] },
  { canonical: "Rust", category: "hard", synonyms: ["rust", "rustlang"] },
  { canonical: "Ruby", category: "hard", synonyms: ["ruby", "rails", "ruby on rails"] },
  { canonical: "PHP", category: "hard", synonyms: ["php", "laravel"] },
  { canonical: "Swift", category: "hard", synonyms: ["swift"] },
  { canonical: "Kotlin", category: "hard", synonyms: ["kotlin"] },
  { canonical: "SQL", category: "hard", synonyms: ["sql", "tsql", "plsql", "pl/sql"] },
  { canonical: "R", category: "hard", synonyms: ["r programming", "r language"] },
  { canonical: "Scala", category: "hard", synonyms: ["scala"] },
  { canonical: "Shell scripting", category: "hard", synonyms: ["bash", "shell", "shell script", "zsh"] },

  // Frontend
  { canonical: "React", category: "hard", synonyms: ["react", "reactjs", "react.js"] },
  { canonical: "Vue", category: "hard", synonyms: ["vue", "vuejs", "vue.js"] },
  { canonical: "Angular", category: "hard", synonyms: ["angular", "angularjs"] },
  { canonical: "Next.js", category: "hard", synonyms: ["next.js", "nextjs"] },
  { canonical: "HTML", category: "hard", synonyms: ["html", "html5"] },
  { canonical: "CSS", category: "hard", synonyms: ["css", "css3"] },
  { canonical: "Tailwind CSS", category: "hard", synonyms: ["tailwind", "tailwindcss"] },
  { canonical: "SASS", category: "hard", synonyms: ["sass", "scss"] },
  { canonical: "Redux", category: "hard", synonyms: ["redux"] },

  // Backend / infra
  { canonical: "Node.js", category: "hard", synonyms: ["node", "nodejs", "node.js"] },
  { canonical: "Express", category: "hard", synonyms: ["express", "expressjs", "express.js"] },
  { canonical: "Django", category: "hard", synonyms: ["django"] },
  { canonical: "Flask", category: "hard", synonyms: ["flask"] },
  { canonical: "Spring Boot", category: "hard", synonyms: ["spring", "spring boot", "springboot"] },
  { canonical: "GraphQL", category: "hard", synonyms: ["graphql"] },
  { canonical: "REST API", category: "hard", synonyms: ["rest", "rest api", "restful", "restful api"] },
  { canonical: "Microservices", category: "hard", synonyms: ["microservices", "microservice"] },

  // Databases
  { canonical: "PostgreSQL", category: "hard", synonyms: ["postgres", "postgresql", "psql"] },
  { canonical: "MySQL", category: "hard", synonyms: ["mysql"] },
  { canonical: "MongoDB", category: "hard", synonyms: ["mongo", "mongodb"] },
  { canonical: "Redis", category: "hard", synonyms: ["redis"] },
  { canonical: "Elasticsearch", category: "hard", synonyms: ["elasticsearch", "elastic search"] },
  { canonical: "DynamoDB", category: "hard", synonyms: ["dynamodb", "dynamo db"] },

  // Cloud / DevOps
  { canonical: "AWS", category: "tool", synonyms: ["aws", "amazon web services"] },
  { canonical: "Azure", category: "tool", synonyms: ["azure", "microsoft azure"] },
  { canonical: "GCP", category: "tool", synonyms: ["gcp", "google cloud", "google cloud platform"] },
  { canonical: "Docker", category: "tool", synonyms: ["docker"] },
  { canonical: "Kubernetes", category: "tool", synonyms: ["kubernetes", "k8s"] },
  { canonical: "Terraform", category: "tool", synonyms: ["terraform"] },
  { canonical: "Jenkins", category: "tool", synonyms: ["jenkins"] },
  { canonical: "CI/CD", category: "hard", synonyms: ["ci/cd", "cicd", "continuous integration", "continuous deployment", "continuous delivery"] },
  { canonical: "Git", category: "tool", synonyms: ["git"] },
  { canonical: "GitHub", category: "tool", synonyms: ["github"] },
  { canonical: "GitLab", category: "tool", synonyms: ["gitlab"] },
  { canonical: "Linux", category: "tool", synonyms: ["linux", "unix"] },
  { canonical: "Nginx", category: "tool", synonyms: ["nginx"] },
  { canonical: "Ansible", category: "tool", synonyms: ["ansible"] },

  // Data / AI
  { canonical: "Machine Learning", category: "hard", synonyms: ["machine learning", "ml"] },
  { canonical: "Deep Learning", category: "hard", synonyms: ["deep learning", "dl"] },
  { canonical: "TensorFlow", category: "tool", synonyms: ["tensorflow"] },
  { canonical: "PyTorch", category: "tool", synonyms: ["pytorch"] },
  { canonical: "Pandas", category: "tool", synonyms: ["pandas"] },
  { canonical: "NumPy", category: "tool", synonyms: ["numpy"] },
  { canonical: "Scikit-learn", category: "tool", synonyms: ["scikit-learn", "sklearn", "scikit learn"] },
  { canonical: "NLP", category: "hard", synonyms: ["nlp", "natural language processing"] },
  { canonical: "Computer Vision", category: "hard", synonyms: ["computer vision", "cv"] },
  { canonical: "Data Analysis", category: "hard", synonyms: ["data analysis", "data analytics"] },
  { canonical: "Data Science", category: "hard", synonyms: ["data science"] },
  { canonical: "Statistics", category: "hard", synonyms: ["statistics", "statistical analysis"] },
  { canonical: "Tableau", category: "tool", synonyms: ["tableau"] },
  { canonical: "Power BI", category: "tool", synonyms: ["power bi", "powerbi"] },
  { canonical: "Excel", category: "tool", synonyms: ["excel", "microsoft excel", "ms excel"] },
  { canonical: "ETL", category: "hard", synonyms: ["etl", "extract transform load"] },
  { canonical: "Apache Spark", category: "tool", synonyms: ["spark", "apache spark", "pyspark"] },
  { canonical: "Hadoop", category: "tool", synonyms: ["hadoop"] },
  { canonical: "Airflow", category: "tool", synonyms: ["airflow", "apache airflow"] },

  // QA / Testing
  { canonical: "Jest", category: "tool", synonyms: ["jest"] },
  { canonical: "Selenium", category: "tool", synonyms: ["selenium"] },
  { canonical: "Cypress", category: "tool", synonyms: ["cypress"] },
  { canonical: "Unit Testing", category: "hard", synonyms: ["unit testing", "unit tests"] },
  { canonical: "Test Automation", category: "hard", synonyms: ["test automation", "automated testing"] },

  // Mobile
  { canonical: "React Native", category: "hard", synonyms: ["react native"] },
  { canonical: "Flutter", category: "hard", synonyms: ["flutter"] },
  { canonical: "iOS Development", category: "hard", synonyms: ["ios", "ios development"] },
  { canonical: "Android Development", category: "hard", synonyms: ["android", "android development"] },

  // Design / Product
  { canonical: "Figma", category: "tool", synonyms: ["figma"] },
  { canonical: "Sketch", category: "tool", synonyms: ["sketch"] },
  { canonical: "Adobe XD", category: "tool", synonyms: ["adobe xd", "xd"] },
  { canonical: "Photoshop", category: "tool", synonyms: ["photoshop", "adobe photoshop"] },
  { canonical: "Illustrator", category: "tool", synonyms: ["illustrator", "adobe illustrator"] },
  { canonical: "UI/UX Design", category: "hard", synonyms: ["ui/ux", "ui ux", "ux design", "ui design", "user experience", "user interface"] },
  { canonical: "Wireframing", category: "hard", synonyms: ["wireframing", "wireframes"] },
  { canonical: "Prototyping", category: "hard", synonyms: ["prototyping", "prototypes"] },

  // Project management
  { canonical: "Agile", category: "hard", synonyms: ["agile", "agile methodology"] },
  { canonical: "Scrum", category: "hard", synonyms: ["scrum"] },
  { canonical: "Kanban", category: "hard", synonyms: ["kanban"] },
  { canonical: "Jira", category: "tool", synonyms: ["jira"] },
  { canonical: "Confluence", category: "tool", synonyms: ["confluence"] },
  { canonical: "Trello", category: "tool", synonyms: ["trello"] },
  { canonical: "Asana", category: "tool", synonyms: ["asana"] },
  { canonical: "Slack", category: "tool", synonyms: ["slack"] },
  { canonical: "Project Management", category: "hard", synonyms: ["project management", "pmp"] },

  // Business / Marketing
  { canonical: "SEO", category: "hard", synonyms: ["seo", "search engine optimization"] },
  { canonical: "SEM", category: "hard", synonyms: ["sem", "search engine marketing"] },
  { canonical: "Google Analytics", category: "tool", synonyms: ["google analytics", "ga4", "ga"] },
  { canonical: "Google Ads", category: "tool", synonyms: ["google ads", "adwords"] },
  { canonical: "Facebook Ads", category: "tool", synonyms: ["facebook ads", "meta ads"] },
  { canonical: "Content Marketing", category: "hard", synonyms: ["content marketing"] },
  { canonical: "Email Marketing", category: "hard", synonyms: ["email marketing"] },
  { canonical: "Social Media Marketing", category: "hard", synonyms: ["social media marketing", "smm"] },
  { canonical: "Copywriting", category: "hard", synonyms: ["copywriting", "copy writing"] },
  { canonical: "CRM", category: "hard", synonyms: ["crm", "customer relationship management"] },
  { canonical: "Salesforce", category: "tool", synonyms: ["salesforce"] },
  { canonical: "HubSpot", category: "tool", synonyms: ["hubspot"] },
  { canonical: "Financial Modeling", category: "hard", synonyms: ["financial modeling", "financial modelling"] },
  { canonical: "Accounting", category: "hard", synonyms: ["accounting", "bookkeeping"] },
  { canonical: "QuickBooks", category: "tool", synonyms: ["quickbooks"] },
  { canonical: "SAP", category: "tool", synonyms: ["sap"] },
  { canonical: "Business Analysis", category: "hard", synonyms: ["business analysis", "business analyst"] },
  { canonical: "Product Management", category: "hard", synonyms: ["product management", "product manager"] },
  { canonical: "Stakeholder Management", category: "hard", synonyms: ["stakeholder management"] },

  // Soft skills
  { canonical: "Communication", category: "soft", synonyms: ["communication", "communication skills"] },
  { canonical: "Leadership", category: "soft", synonyms: ["leadership", "leader"] },
  { canonical: "Teamwork", category: "soft", synonyms: ["teamwork", "team player", "collaboration", "collaborative"] },
  { canonical: "Problem Solving", category: "soft", synonyms: ["problem solving", "problem-solving"] },
  { canonical: "Critical Thinking", category: "soft", synonyms: ["critical thinking"] },
  { canonical: "Time Management", category: "soft", synonyms: ["time management"] },
  { canonical: "Adaptability", category: "soft", synonyms: ["adaptability", "adaptable"] },
  { canonical: "Creativity", category: "soft", synonyms: ["creativity", "creative"] },
  { canonical: "Attention to Detail", category: "soft", synonyms: ["attention to detail", "detail-oriented", "detail oriented"] },
  { canonical: "Interpersonal Skills", category: "soft", synonyms: ["interpersonal", "interpersonal skills"] },
  { canonical: "Presentation Skills", category: "soft", synonyms: ["presentation skills", "presenting"] },
  { canonical: "Negotiation", category: "soft", synonyms: ["negotiation", "negotiating"] },
  { canonical: "Mentoring", category: "soft", synonyms: ["mentoring", "mentorship", "coaching"] },

  // Certifications
  { canonical: "AWS Certified", category: "certification", synonyms: ["aws certified", "aws certification"] },
  { canonical: "PMP", category: "certification", synonyms: ["pmp", "pmp certified", "pmp certification"] },
  { canonical: "CFA", category: "certification", synonyms: ["cfa"] },
  { canonical: "CPA", category: "certification", synonyms: ["cpa"] },
  { canonical: "Six Sigma", category: "certification", synonyms: ["six sigma", "lean six sigma"] },
  { canonical: "ITIL", category: "certification", synonyms: ["itil"] },
  { canonical: "Scrum Master", category: "certification", synonyms: ["scrum master", "csm", "certified scrum master"] },
  { canonical: "Google Cloud Certified", category: "certification", synonyms: ["gcp certified", "google cloud certified"] },
  { canonical: "Azure Certified", category: "certification", synonyms: ["azure certified", "azure certification"] },

  // Education
  { canonical: "Bachelor's Degree", category: "education", synonyms: ["bachelor", "bachelors", "bachelor's", "b.a.", "b.s.", "bs", "ba", "bsc", "b.sc"] },
  { canonical: "Master's Degree", category: "education", synonyms: ["master", "masters", "master's", "m.a.", "m.s.", "ms", "ma", "msc", "m.sc"] },
  { canonical: "MBA", category: "education", synonyms: ["mba", "m.b.a."] },
  { canonical: "PhD", category: "education", synonyms: ["phd", "ph.d", "doctorate"] },
  { canonical: "Computer Science", category: "education", synonyms: ["computer science", "cs degree", "b.tech", "btech", "m.tech", "mtech"] },
  { canonical: "Engineering", category: "education", synonyms: ["engineering", "engineer"] },
];

// Stopwords to ignore during keyword extraction
export const STOPWORDS = new Set([
  "a","an","the","and","or","but","if","then","else","when","at","by","for","with","about","against",
  "between","into","through","during","before","after","above","below","to","from","up","down","in",
  "out","on","off","over","under","again","further","then","once","here","there","all","any","both",
  "each","few","more","most","other","some","such","no","nor","not","only","own","same","so","than",
  "too","very","can","will","just","should","now","is","are","was","were","be","been","being","have",
  "has","had","having","do","does","did","doing","would","could","should","may","might","must","shall",
  "of","this","that","these","those","i","you","he","she","it","we","they","them","their","our","your",
  "us","me","my","his","her","its","as","also","etc","eg","ie","per","via","also","across","within",
  "among","upon","including","include","includes","included","using","use","used","uses","work","working",
  "role","team","company","business","ability","strong","good","excellent","required","requirements",
  "experience","years","year","skills","skill","knowledge","understanding","familiar","familiarity",
  "proficient","proficiency","proven","demonstrated","preferred","plus","bonus","nice","must","need",
  "responsibilities","responsibility","duties","opportunity","candidate","candidates","looking","seeking",
  "join","new","other","related","similar","various","many","several","different","one","two","three",
  "job","position","hiring","hire","apply","description","overview","summary","location","salary",
  "benefits","offer","offers","provide","provides","provided",
]);
