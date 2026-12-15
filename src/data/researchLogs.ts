export interface TopologyNode {
  id: string;
  x: number;
  y: number;
  label: string;
  accent?: 'magenta' | 'cyan' | 'violet' | 'ink';
}

export interface TopologyEdge {
  from: string;
  to: string;
  dashed?: boolean;
}

export interface ResearchSection {
  heading: {
    en: string;
    vi: string;
  };
  paragraphs: {
    en: string[];
    vi: string[];
  };
  codeSnippet?: string;
}

export interface ResearchLog {
  index: string;
  slug: string;
  year: string;
  tag: 'ADV-RL' | 'UPCOMING' | 'ADV-MALWARE';
  severity: string;
  digest: string;
  title: {
    en: string;
    vi: string;
  };
  abstract: {
    en: string;
    vi: string;
  };
  topology: {
    nodes: TopologyNode[];
    edges: TopologyEdge[];
  };
  sections: ResearchSection[];
}

export const RESEARCH_LOGS: ResearchLog[] = [
  {
    index: '0x01',
    slug: 'adversarial-malware-rl',
    year: 'PAPER 01',
    tag: 'ADV-RL',
    severity: 'PUBLISHED // RL-EVASION',
    digest: 'topic:adversarial-malware-rl',
    title: {
      en: 'Adversarial Malware Generation via Reinforcement Learning',
      vi: 'Sinh Mã Độc Đối Kháng Bằng Học Tăng Cường (Adversarial Malware RL)',
    },
    abstract: {
      en: 'Formulating problem-space PE binary mutation as a sequential decision process to evaluate evasion robustness of static malware detectors while preserving executable functionality.',
      vi: 'Mô hình hóa biến đổi nhị phân PE trong không gian bài toán dưới dạng quá trình ra quyết định tuần tự nhằm đánh giá độ bền của bộ phát hiện mã độc ML mà vẫn bảo toàn tính thực thi.',
    },
    topology: {
      nodes: [
        { id: 'n1', x: 28, y: 80, label: 'PE_SAMPLE', accent: 'ink' },
        { id: 'n2', x: 96, y: 40, label: 'STATE_OBS', accent: 'cyan' },
        { id: 'n3', x: 102, y: 120, label: 'RL_POLICY', accent: 'violet' },
        { id: 'n4', x: 184, y: 44, label: 'PE_MUTATE', accent: 'cyan' },
        { id: 'n5', x: 250, y: 80, label: 'DETECTOR', accent: 'magenta' },
      ],
      edges: [
        { from: 'n1', to: 'n2' },
        { from: 'n2', to: 'n3' },
        { from: 'n3', to: 'n4' },
        { from: 'n4', to: 'n5' },
        { from: 'n5', to: 'n3', dashed: true },
      ],
    },
    sections: [
      {
        heading: {
          en: '1. Research Scope & Markov Decision Formulation',
          vi: '1. Phạm Vi Nghiên Cứu & Bài Toán Markov',
        },
        paragraphs: {
          en: [
            'Machine-learning-based static PE detectors remain vulnerable to structure-preserving byte and section manipulations operating directly in problem space rather than unconstrained feature vectors.',
            'By casting each binary transformation as an action within a reinforcement learning policy loop, an agent queries black-box confidence scores and iteratively selects valid format-compliant mutations until evasion or budget exhaustion.',
          ],
          vi: [
            'Các bộ phát hiện mã độc tĩnh dựa trên học máy vẫn tồn tại điểm yếu trước những phép biến đổi byte và section bảo toàn cấu trúc trực tiếp trong không gian bài toán thay vì chỉ tác động lên vector đặc trưng.',
            'Bằng cách biểu diễn mỗi phép biến đổi tệp nhị phân như một hành động trong vòng lặp học tăng cường, tác tử truy vấn điểm tin cậy hộp đen và chọn chuỗi biến đổi hợp lệ cho đến khi vượt qua bộ dò hoặc hết ngân sách bước.',
          ],
        },
        codeSnippet: `// Abstract RL evasion episode loop (placeholder note — insert venue/DOI link)
state  = extract_binary_state(pe_bytes)
action = policy.select_valid_mutation(state)
child  = apply_format_preserving_transform(pe_bytes, action)
reward = detector.evasion_reward(child) - semantic_penalty(pe_bytes, child)`,
      },
      {
        heading: {
          en: '2. Functionality Verification & Defensive Takeaways',
          vi: '2. Kiểm Chứng Hành Vi & Gợi Ý Phòng Thủ',
        },
        paragraphs: {
          en: [
            'Every mutated artifact is constrained against structural breakage checks so adversarial samples reflect realistic threats capable of motivating adversarial training and multi-view detection hardening.',
          ],
          vi: [
            'Mọi mẫu biến thể đều phải đi qua bước ràng buộc toàn vẹn cấu trúc để phản ánh đúng mối đe dọa thực tế, làm cơ sở cho huấn luyện đối kháng và gia cố hệ thống phát hiện đa góc nhìn.',
          ],
        },
      },
    ],
  },
  {
    index: '0x02',
    slug: 'adversarial-malware-upcoming',
    year: 'PAPER 02',
    tag: 'UPCOMING',
    severity: 'UPCOMING // IN PROGRESS',
    digest: 'status:manuscript-in-prep',
    title: {
      en: 'Adversarial Malware Research [UPCOMING]',
      vi: 'Nghiên Cứu Mã Độc Đối Kháng Tiếp Theo [UPCOMING]',
    },
    abstract: {
      en: 'Upcoming follow-up study extending adversarial malware analysis beyond single-policy evasion toward resilient defense mechanisms and realistic problem-space constraints.',
      vi: 'Công trình kế tiếp đang thực hiện nhằm mở rộng phân tích mã độc đối kháng theo hướng ràng buộc thực tế và cơ chế phòng thủ bền vững.',
    },
    topology: {
      nodes: [
        { id: 'n1', x: 28, y: 80, label: 'SAMPLE_IN', accent: 'ink' },
        { id: 'n2', x: 102, y: 42, label: 'CONSTRAINTS', accent: 'violet' },
        { id: 'n3', x: 102, y: 120, label: 'BEHAVIOR', accent: 'cyan' },
        { id: 'n4', x: 184, y: 80, label: 'ADV_EVAL', accent: 'magenta' },
        { id: 'n5', x: 252, y: 80, label: 'DEFENSE', accent: 'violet' },
      ],
      edges: [
        { from: 'n1', to: 'n2' },
        { from: 'n1', to: 'n3' },
        { from: 'n2', to: 'n4' },
        { from: 'n3', to: 'n4', dashed: true },
        { from: 'n4', to: 'n5' },
      ],
    },
    sections: [
      {
        heading: {
          en: '1. Work in Progress — Publication Pending',
          vi: '1. Đang Hoàn Thiện — Chờ Công Bố',
        },
        paragraphs: {
          en: [
            'This entry serves as the active research slot for Paper 02 on adversarial malware. Technical methodology, experimental benchmarks, and preprint links will populate this page upon release.',
            'For research collaboration or preprint inquiries, reach out via bardai0710@gmail.com or the encrypted signal terminal below.',
          ],
          vi: [
            'Đây là hồ sơ nghiên cứu đang triển khai cho Bài báo số 02 về mã độc đối kháng. Phương pháp chi tiết, số liệu thực nghiệm và liên kết bản thảo sẽ được cập nhật khi công bố.',
            'Mọi trao đổi hợp tác nghiên cứu có thể liên hệ qua bardai0710@gmail.com hoặc terminal bên dưới.',
          ],
        },
      },
    ],
  },
];

export function getResearchLogBySlug(slug: string): ResearchLog | undefined {
  return RESEARCH_LOGS.find((item) => item.slug === slug);
}
