import type { ImageMetadata } from 'astro';
import plate01 from '@/assets/photos/plate-01.png';
import plate01RawUrl from '@/assets/photos/plate-01.png?url';
import plate02 from '@/assets/photos/plate-02.png';
import plate02RawUrl from '@/assets/photos/plate-02.png?url';
import plate03 from '@/assets/photos/plate-03.png';
import plate03RawUrl from '@/assets/photos/plate-03.png?url';
import plate04 from '@/assets/photos/plate-04.png';
import plate04RawUrl from '@/assets/photos/plate-04.png?url';
import plate05 from '@/assets/photos/plate-05.png';
import plate05RawUrl from '@/assets/photos/plate-05.png?url';
import { GENERATED_PLATE_CHECKSUMS } from './generatedChecksums';

export interface ForensicPhotoPlate {
  id: string;
  code: string;
  title: {
    en: string;
    vi: string;
  };
  caption: {
    en: string;
    vi: string;
  };
  exif: {
    focal: string;
    aperture: string;
    shutter: string;
    iso: string;
    stock: string;
  };
  coordinates: string;
  layout: {
    colSpan: 'wide' | 'tall' | 'offset-right' | 'center-narrow' | 'panoramic';
    parallaxSpeed: number;
  };
  image: ImageMetadata;
  rawPngUrl: string;
  sha256: string;
  width: number;
  height: number;
}

export const PHOTO_PLATES: ForensicPhotoPlate[] = [
  {
    id: 'plate-01',
    code: 'PL.01 // VOID-PRISM',
    title: {
      en: 'Into The Void Spectral Prism',
      vi: 'Lăng Kính Quang Phổ Into The Void',
    },
    caption: {
      en: 'Chromatic refraction streaks tearing across dark glass between reality and signal.',
      vi: 'Dải khúc xạ đa sắc xé ngang nền kính đen tại ranh giới giữa thực tại và tín hiệu.',
    },
    exif: {
      focal: '50MM',
      aperture: 'F/1.4',
      shutter: '1/250S',
      iso: '200',
      stock: 'PRISM 1086',
    },
    coordinates: '10.7769°N 106.7009°E',
    layout: {
      colSpan: 'center-narrow',
      parallaxSpeed: 0.1,
    },
    image: plate01,
    rawPngUrl: plate01RawUrl,
    sha256: GENERATED_PLATE_CHECKSUMS['plate-01']?.sha256 ?? '',
    width: GENERATED_PLATE_CHECKSUMS['plate-01']?.width ?? 1086,
    height: GENERATED_PLATE_CHECKSUMS['plate-01']?.height ?? 1448,
  },
  {
    id: 'plate-02',
    code: 'PL.02 // VIADUCT',
    title: {
      en: 'Overpass Canopy & Red Phase',
      vi: 'Cầu Vượt Tán Lá & Nhịp Đèn Đỏ',
    },
    caption: {
      en: 'Elevated concrete flyover and midday commuters captured beneath filtered foliage.',
      vi: 'Cầu vượt bê tông và dòng xe giữa trưa nhìn xuyên qua tán lá xanh dày.',
    },
    exif: {
      focal: '35MM',
      aperture: 'F/2.8',
      shutter: '1/500S',
      iso: '160',
      stock: 'STREET 2560',
    },
    coordinates: '10.8012°N 106.7185°E',
    layout: {
      colSpan: 'offset-right',
      parallaxSpeed: -0.09,
    },
    image: plate02,
    rawPngUrl: plate02RawUrl,
    sha256: GENERATED_PLATE_CHECKSUMS['plate-02']?.sha256 ?? '',
    width: GENERATED_PLATE_CHECKSUMS['plate-02']?.width ?? 2560,
    height: GENERATED_PLATE_CHECKSUMS['plate-02']?.height ?? 1536,
  },
  {
    id: 'plate-03',
    code: 'PL.03 // CONCRETE',
    title: {
      en: 'Azure Concrete & Palm Vertical',
      vi: 'Khối Bê Tông Lam & Hàng Cọ',
    },
    caption: {
      en: 'Sun-bleached modernist balconies intersected by sharp diagonal shadows and palms.',
      vi: 'Ban công kiến trúc hiện đại nắng gắt giao cắt cùng bóng đổ chéo và thân cọ thẳng đứng.',
    },
    exif: {
      focal: '35MM',
      aperture: 'F/4.0',
      shutter: '1/1000S',
      iso: '100',
      stock: 'ARCH 1920',
    },
    coordinates: '10.7794°N 106.6962°E',
    layout: {
      colSpan: 'tall',
      parallaxSpeed: 0.14,
    },
    image: plate03,
    rawPngUrl: plate03RawUrl,
    sha256: GENERATED_PLATE_CHECKSUMS['plate-03']?.sha256 ?? '',
    width: GENERATED_PLATE_CHECKSUMS['plate-03']?.width ?? 1920,
    height: GENERATED_PLATE_CHECKSUMS['plate-03']?.height ?? 2560,
  },
  {
    id: 'plate-04',
    code: 'PL.04 // HALATION',
    title: {
      en: 'Silhouetted Branches on Raw Strip',
      vi: 'Bóng Cành Cây Trên Dải Phim Thô',
    },
    caption: {
      en: 'High-grain silver halide contact print with bare branches, power mast, and rebate light leak.',
      vi: 'Bản rọi phim bạc hạt mịn ghi lại cành cây khô, cột điện và vệt lọt sáng ở mép phim.',
    },
    exif: {
      focal: '28MM',
      aperture: 'F/2.0',
      shutter: '1/125S',
      iso: '800',
      stock: 'CHEBBV REBATE',
    },
    coordinates: '10.7728°N 106.7051°E',
    layout: {
      colSpan: 'panoramic',
      parallaxSpeed: 0.08,
    },
    image: plate04,
    rawPngUrl: plate04RawUrl,
    sha256: GENERATED_PLATE_CHECKSUMS['plate-04']?.sha256 ?? '',
    width: GENERATED_PLATE_CHECKSUMS['plate-04']?.width ?? 2560,
    height: GENERATED_PLATE_CHECKSUMS['plate-04']?.height ?? 1440,
  },
  {
    id: 'plate-05',
    code: 'PL.05 // HORIZON',
    title: {
      en: 'Sea Window Through Coastal Foliage',
      vi: 'Cửa Sổ Biển Qua Vòm Cây Duyên Hải',
    },
    caption: {
      en: 'Dark silhouetted tree canopy framing a quiet luminous band of open sea horizon.',
      vi: 'Vòm lá sẫm ngược sáng đóng khung dải chân trời biển lặng đầy ánh sáng.',
    },
    exif: {
      focal: '50MM',
      aperture: 'F/5.6',
      shutter: '1/640S',
      iso: '100',
      stock: 'COAST 1920',
    },
    coordinates: '10.3460°N 107.0843°E',
    layout: {
      colSpan: 'wide',
      parallaxSpeed: -0.11,
    },
    image: plate05,
    rawPngUrl: plate05RawUrl,
    sha256: GENERATED_PLATE_CHECKSUMS['plate-05']?.sha256 ?? '',
    width: GENERATED_PLATE_CHECKSUMS['plate-05']?.width ?? 1920,
    height: GENERATED_PLATE_CHECKSUMS['plate-05']?.height ?? 2560,
  },
];
