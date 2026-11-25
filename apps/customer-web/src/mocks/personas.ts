import type { OcrData } from '../api/types';

/**
 * Test personas (design section 9.1). The eKYC simulators recognise a persona by a token in the
 * uploaded file name, e.g. "an-id-front.png" → persona "an". Sample images live in test-data/ekyc.
 * Unknown file names behave like an unreadable photo.
 */
export interface Persona {
  key: string;
  ocr: OcrData;
  faceScore: number;
  aml: 'CLEAR' | 'PEP' | 'BLACKLIST';
  score: number;
  /** Has an overdue loan in the bank's credit history (rule R1). */
  overdueHistory?: boolean;
  appraisal?: { type: 'PROPERTY' | 'CAR'; value: number; reject?: string };
  note: string;
}

const addr = (s: string) => `${s}, Ho Chi Minh City`;

export const PERSONAS: Persona[] = [
  { key: 'an', faceScore: 92, aml: 'CLEAR', score: 760, note: 'Green label; 40M loan is auto-approved',
    ocr: { fullName: 'NGUYEN VAN AN', idNumber: '079090001234', dateOfBirth: '1990-05-12', gender: 'MALE', expiryDate: '2035-05-12', address: addr('12 Le Loi, Ben Nghe Ward, District 1') } },
  { key: 'binh', faceScore: 72, aml: 'CLEAR', score: 715, note: 'Yellow label (face 72); 120M loan goes to manual review',
    ocr: { fullName: 'TRAN THI BINH', idNumber: '079188002345', dateOfBirth: '1988-08-20', gender: 'FEMALE', expiryDate: '2033-08-20', address: addr('45 Nguyen Trai, Ward 2, District 5') } },
  { key: 'chi', faceScore: 45, aml: 'CLEAR', score: 690, note: 'Selfie fails (45); locked after the 3rd failure in a day',
    ocr: { fullName: 'LE MINH CHI', idNumber: '079195003456', dateOfBirth: '1995-02-03', gender: 'FEMALE', expiryDate: '2040-02-03', address: addr('8 Hai Ba Trung, Tan Dinh Ward, District 1') } },
  { key: 'dung', faceScore: 88, aml: 'CLEAR', score: 700, note: 'ID card expired → ID_EXPIRED',
    ocr: { fullName: 'PHAM QUOC DUNG', idNumber: '079085004567', dateOfBirth: '1985-11-30', gender: 'MALE', expiryDate: '2025-03-01', address: addr('101 Cach Mang Thang Tam, Ward 10, District 3') } },
  { key: 'em', faceScore: 90, aml: 'BLACKLIST', score: 720, note: 'AML blacklist → onboarding auto-rejected',
    ocr: { fullName: 'HOANG VAN EM', idNumber: '079092005678', dateOfBirth: '1992-07-07', gender: 'MALE', expiryDate: '2037-07-07', address: addr('23 Vo Van Tan, Ward 6, District 3') } },
  { key: 'giang', faceScore: 91, aml: 'PEP', score: 780, note: 'PEP match → red label in the KYC queue',
    ocr: { fullName: 'VU THU GIANG', idNumber: '079080006789', dateOfBirth: '1980-04-15', gender: 'FEMALE', expiryDate: '2030-04-15', address: addr('5 Ton Duc Thang, Ben Nghe Ward, District 1') } },
  { key: 'ha', faceScore: 93, aml: 'CLEAR', score: 650, note: '19 years old → AGE_NOT_ELIGIBLE',
    ocr: { fullName: 'DO THI HA', idNumber: '079207007890', dateOfBirth: '2007-09-01', gender: 'FEMALE', expiryDate: '2032-09-01', address: addr('77 Phan Xich Long, Ward 2, Phu Nhuan') } },
  { key: 'khoa', faceScore: 89, aml: 'CLEAR', score: 680, overdueHistory: true, note: 'Overdue loan in credit history → OVERDUE_EXISTING',
    ocr: { fullName: 'BUI DANG KHOA', idNumber: '079087008901', dateOfBirth: '1987-01-25', gender: 'MALE', expiryDate: '2032-01-25', address: addr('300 Dien Bien Phu, Ward 17, Binh Thanh') } },
  { key: 'lan', faceScore: 90, aml: 'CLEAR', score: 740, appraisal: { type: 'PROPERTY', value: 2_000_000_000 }, note: 'Apartment appraised 2B; asks 1.5B (LTV 75%) → counter-offer 1.4B',
    ocr: { fullName: 'DANG NGOC LAN', idNumber: '079186009012', dateOfBirth: '1986-12-12', gender: 'FEMALE', expiryDate: '2036-12-12', address: addr('18 Nguyen Huu Canh, Ward 22, Binh Thanh') } },
  { key: 'minh', faceScore: 87, aml: 'CLEAR', score: 720, appraisal: { type: 'CAR', value: 800_000_000 }, note: 'Car appraised 800M; asks 480M (LTV exactly 60%) → valid',
    ocr: { fullName: 'NGO DUC MINH', idNumber: '079089010123', dateOfBirth: '1989-06-18', gender: 'MALE', expiryDate: '2034-06-18', address: addr('9 Pham Van Dong, Hiep Binh Chanh, Thu Duc') } },
  { key: 'nga', faceScore: 86, aml: 'CLEAR', score: 705, appraisal: { type: 'CAR', value: 350_000_000, reject: 'Car is older than 10 years' }, note: '12-year-old car → appraisal rejected',
    ocr: { fullName: 'LY THANH NGA', idNumber: '079191011234', dateOfBirth: '1991-03-09', gender: 'FEMALE', expiryDate: '2036-03-09', address: addr('66 Nguyen Van Linh, Tan Phong, District 7') } },
];

export function personaFromFileName(name: string): Persona | null {
  const tokens = name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return PERSONAS.find((p) => tokens.includes(p.key)) ?? null;
}

export function personaByKey(key: string | null | undefined): Persona | null {
  return PERSONAS.find((p) => p.key === key) ?? null;
}
