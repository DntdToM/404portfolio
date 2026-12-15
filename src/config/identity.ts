export interface IdentityConfig {
  handle: string;
  fullNamePlaceholder: string;
  siteTitle: string;
  role: {
    en: string;
    vi: string;
  };
  locationCoords: string;
  locationLabel: {
    en: string;
    vi: string;
  };
  domainPlaceholder: string;
  emailPlaceholder: string;
  formEndpointPlaceholder: string;
  pgpKeyId: string;
  pgpFingerprint: string;
  pgpPublicKeyBlock: string;
  copyrightNotice: {
    en: string;
    vi: string;
  };
}

export const IDENTITY: IdentityConfig = {
  handle: '404C0d3',
  fullNamePlaceholder: '404C0d3',
  siteTitle: 'OPTICAL VOID — 404C0d3 // SECURITY RESEARCHER',
  role: {
    en: 'SECURITY RESEARCHER & PHOTOGRAPHER',
    vi: 'SECURITY RESEARCHER // NGHIÊN CỨU BẢO MẬT & NHIẾP ẢNH',
  },
  locationCoords: '10.7769° N // 106.7009° E',
  locationLabel: {
    en: 'SECTOR 07 // SAIGON DARKROOM',
    vi: 'PHÂN KHU 07 // PHÒNG TỐI SÀI GÒN',
  },
  domainPlaceholder: 'https://404portfolio-mu.vercel.app',
  emailPlaceholder: 'bardai0710@gmail.com',
  formEndpointPlaceholder: 'https://formspree.io/f/mjyryvgp',
  pgpKeyId: '0x9F4C2E81A70D3B19',
  pgpFingerprint: '9F4C 2E81 A70D 3B19 C8E2  4410 7A9B 55D0 118E 04A2',
  pgpPublicKeyBlock: `-----BEGIN PGP PUBLIC KEY BLOCK-----
Comment: Placeholder Key — Replace with 404C0d3 public key in src/config/identity.ts

mQINBGaOpticalVoidBEAD8s9K3xV7nQp2L0mR4tY8wZ1cF6hJ9uB3vN5kM2
pQ7rS4tU8vW1xY6zA0bC3dE5fG8hI1jK4lM7nO0pQ3rS6tU9vW2xY5zA8bC1
dE4fG7hI0jK3lM6nO9pQ2rS5tU8vW1xY4zA7bC0dE3fG6hI9jK2lM5nO8pQ1
rS4tU7vW0xY3zA6bC9dE2fG5hI8jK1lM4nO7pQ0rS3tU6vW9xY2zA5bC8dE1
=VOID
-----END PGP PUBLIC KEY BLOCK-----`,
  copyrightNotice: {
    en: '© 2026 404C0d3 // ZERO-TRACKER STATIC BUILD — ALL PLATES EMBEDDED WITH LSB TELEMETRY',
    vi: '© 2026 404C0d3 // BẢN TĨNH KHÔNG THEO DÕI — NHÚNG DỮ LIỆU LSB NGUYÊN BẢN',
  },
};
