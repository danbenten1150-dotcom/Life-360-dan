// Default categories, account types, activity types. Ids are stable slugs so parsers/tests can rely on them.
export const SCHEMA_VERSION = 1;
export const ACCOUNT_TYPES = {
  cash: { icon: '💵', th: 'เงินสด', en: 'Cash' },
  bank: { icon: '🏦', th: 'บัญชีธนาคาร', en: 'Bank account' },
  credit: { icon: '💳', th: 'บัตรเครดิต', en: 'Credit card', liability: true },
  wallet: { icon: '📱', th: 'กระเป๋าเงินดิจิทัล', en: 'Digital wallet' },
  savings: { icon: '🐷', th: 'บัญชีออมทรัพย์', en: 'Savings', saving: true },
  investment: { icon: '📈', th: 'บัญชีลงทุน', en: 'Investment', saving: true },
};
export const ACTIVITY_TYPES = {
  golf: { icon: '⛳', th: 'ตีกอล์ฟ', en: 'Golf round', group: 'golf', color: '#008a17' },
  workout: { icon: '🏋️', th: 'ออกกำลังกาย', en: 'Workout', group: 'fitness', color: '#00b894' },
  meal: { icon: '🍽️', th: 'มื้ออาหาร', en: 'Meal', group: 'food', color: '#f47230' },
  drive: { icon: '🚗', th: 'ขับรถ', en: 'Drive', group: 'car', color: '#257de0' },
  study: { icon: '📚', th: 'เรียน/อ่านหนังสือ', en: 'Study', group: 'university', color: '#6a4ce2' },
  other: { icon: '✨', th: 'อื่นๆ', en: 'Other', group: null, color: '#9c9c9c' },
};
// [group id, icon, light color, dark color, th, en, scope, group keywords, subs]
// sub: [slug, icon, th, en, keywords]
const G = [
  ['food', '🍜', '#f47230', '#e76624', 'อาหารและเครื่องดื่ม', 'Food & Beverages', 'personal',
    ['กินข้าว', 'ข้าว', 'อาหาร', 'มื้อ', 'food', 'meal', 'eat'], [
      ['breakfast', '🥐', 'อาหารเช้า', 'Breakfast', ['อาหารเช้า', 'ข้าวเช้า', 'breakfast', 'brunch']],
      ['lunch', '🍱', 'อาหารกลางวัน', 'Lunch', ['อาหารกลางวัน', 'ข้าวเที่ยง', 'มื้อเที่ยง', 'lunch']],
      ['dinner', '🍝', 'อาหารเย็น', 'Dinner', ['อาหารเย็น', 'ข้าวเย็น', 'มื้อเย็น', 'dinner', 'supper']],
      ['coffee', '☕', 'กาแฟ', 'Coffee', ['กาแฟ', 'คาเฟ่', 'ลาเต้', 'อเมริกาโน่', 'coffee', 'cafe', 'latte', 'espresso', 'starbucks', 'amazon', 'อเมซอน']],
      ['snacks', '🍪', 'ขนม', 'Snacks', ['ขนม', 'ของว่าง', 'ไอศกรีม', 'ชานม', 'snack', 'ice cream', 'dessert', 'bubble tea']],
      ['restaurants', '🍽️', 'ร้านอาหาร', 'Restaurants', ['ร้านอาหาร', 'บุฟเฟ่ต์', 'ชาบู', 'หมูกระทะ', 'ปิ้งย่าง', 'ซูชิ', 'restaurant', 'buffet', 'shabu', 'sushi', 'bbq']],
      ['delivery', '🛵', 'เดลิเวอรี่', 'Food delivery', ['เดลิเวอรี่', 'สั่งอาหาร', 'delivery', 'grab food', 'grabfood', 'lineman', 'foodpanda', 'shopeefood', 'robinhood']],
    ]],
  ['car', '🚗', '#257de0', '#338ced', 'รถยนต์และการเดินทาง', 'Car & Transportation', 'personal',
    ['รถ', 'car', 'vehicle'], [
      ['fuel', '⛽', 'น้ำมัน', 'Fuel', ['น้ำมัน', 'เติมแก๊ส', 'ดีเซล', 'ปตท', 'บางจาก', 'เชลล์', 'fuel', 'petrol', 'gasoline', 'diesel', 'ptt', 'shell', 'gas station']],
      ['parking', '🅿️', 'ที่จอดรถ', 'Parking', ['ที่จอดรถ', 'ค่าจอด', 'จอดรถ', 'parking']],
      ['expressway', '🛣️', 'ทางด่วน', 'Expressway fees', ['ทางด่วน', 'ทางพิเศษ', 'มอเตอร์เวย์', 'expressway', 'toll', 'easy pass', 'm-pass', 'motorway']],
      ['maintenance', '🔧', 'ซ่อมบำรุง', 'Maintenance', ['ซ่อมรถ', 'บำรุงรักษา', 'เช็คระยะ', 'น้ำมันเครื่อง', 'เปลี่ยนถ่าย', 'ศูนย์บริการ', 'maintenance', 'car service', 'oil change', 'repair']],
      ['tires', '🛞', 'ยาง', 'Tires', ['ยางรถ', 'เปลี่ยนยาง', 'ยาง', 'tire', 'tyre']],
      ['insurance', '🛡️', 'ประกันรถ', 'Insurance', ['ประกันรถ', 'ประกันภัย', 'พรบ', 'ภาษีรถ', 'car insurance', 'insurance']],
      ['mods', '🏎️', 'แต่งรถ', 'Vehicle modifications', ['แต่งรถ', 'ล้อแม็ก', 'modification', 'car mod', 'upgrade car']],
      ['carwash', '🧽', 'ล้างรถ', 'Car wash', ['ล้างรถ', 'เคลือบสี', 'car wash', 'carwash', 'wax']],
      ['public', '🚇', 'เดินทางสาธารณะ', 'Public transportation', ['รถไฟฟ้า', 'แท็กซี่', 'รถเมล์', 'วินมอเตอร์ไซค์', 'bts', 'mrt', 'taxi', 'grab', 'bolt', 'bus', 'train', 'subway']],
    ]],
  ['golf', '⛳', '#008a17', '#0aac23', 'กอล์ฟ', 'Golf', 'personal',
    ['กอล์ฟ', 'golf'], [
      ['greenfee', '⛳', 'ค่ากรีนฟี', 'Green fees', ['กรีนฟี', 'ออกรอบ', 'ตีกอล์ฟ', 'green fee', 'greenfee', 'play golf', 'golf round']],
      ['caddie', '🧑‍🦯', 'ค่าแคดดี้', 'Caddie fees', ['แคดดี้', 'caddie', 'caddy']],
      ['cart', '🛺', 'รถกอล์ฟ', 'Golf cart', ['รถกอล์ฟ', 'golf cart']],
      ['range', '🎯', 'ไดร์ฟเรนจ์', 'Driving range', ['ไดร์ฟเรนจ์', 'ไดรเวอร์เรนจ์', 'ซ้อมไดร์ฟ', 'สนามไดร์ฟ', 'driving range', 'range']],
      ['equipment', '🏌️', 'อุปกรณ์กอล์ฟ', 'Equipment', ['ไม้กอล์ฟ', 'ลูกกอล์ฟ', 'ถุงมือกอล์ฟ', 'อุปกรณ์กอล์ฟ', 'golf club', 'golf ball', 'golf bag', 'golf gear']],
      ['lessons', '🎓', 'เรียนกอล์ฟ', 'Golf lessons', ['เรียนกอล์ฟ', 'โปรกอล์ฟ', 'คอร์สกอล์ฟ', 'golf lesson', 'golf pro', 'golf coach']],
    ]],
  ['fitness', '💪', '#00b894', '#00a888', 'ฟิตเนสและสุขภาพ', 'Fitness & Health', 'personal',
    ['ออกกำลังกาย', 'สุขภาพ', 'fitness', 'health', 'workout'], [
      ['gym', '🏋️', 'ค่าสมาชิกฟิตเนส', 'Gym membership', ['ฟิตเนส', 'ยิม', 'สมาชิกยิม', 'gym', 'fitness membership']],
      ['trainer', '🧑‍🏫', 'เทรนเนอร์', 'Personal trainer', ['เทรนเนอร์', 'เทรนส่วนตัว', 'personal trainer', 'trainer']],
      ['supplements', '💊', 'อาหารเสริม', 'Supplements', ['อาหารเสริม', 'เวย์', 'โปรตีน', 'ครีเอทีน', 'supplement', 'whey', 'protein', 'creatine']],
      ['sportsgear', '👟', 'อุปกรณ์กีฬา', 'Sports equipment', ['อุปกรณ์กีฬา', 'รองเท้าวิ่ง', 'ดัมเบล', 'sports gear', 'running shoes', 'dumbbell']],
      ['medical', '🩺', 'ค่ารักษาพยาบาล', 'Medical expenses', ['ค่ารักษา', 'โรงพยาบาล', 'คลินิก', 'หมอ', 'ทันตกรรม', 'หาหมอ', 'hospital', 'clinic', 'doctor', 'dentist', 'medicine', 'pharmacy', 'ร้านยา']],
    ]],
  ['university', '🎓', '#6a4ce2', '#9887ef', 'มหาวิทยาลัย', 'University', 'personal',
    ['มหาวิทยาลัย', 'มหาลัย', 'university', 'uni'], [
      ['tuition', '🏫', 'ค่าเทอม', 'Tuition', ['ค่าเทอม', 'ค่าเล่าเรียน', 'ค่าลงทะเบียน', 'tuition']],
      ['books', '📖', 'หนังสือ/ตำรา', 'Books', ['หนังสือ', 'ตำรา', 'textbook', 'book']],
      ['uniproject', '🧪', 'โปรเจกต์มหาวิทยาลัย', 'University projects', ['โปรเจกต์', 'โปรเจค', 'งานกลุ่ม', 'project']],
      ['stationery', '✏️', 'เครื่องเขียน', 'Stationery', ['เครื่องเขียน', 'ปากกา', 'สมุด', 'ปริ้น', 'ถ่ายเอกสาร', 'stationery', 'notebook', 'print', 'pen']],
      ['edusub', '💻', 'บริการการศึกษา', 'Education subscriptions', ['คอร์สออนไลน์', 'coursera', 'udemy', 'duolingo', 'online course']],
    ]],
  ['lifestyle', '🛍️', '#ee7fac', '#e24d8b', 'ไลฟ์สไตล์', 'Lifestyle', 'personal',
    ['ไลฟ์สไตล์', 'lifestyle'], [
      ['shopping', '🛍️', 'ช้อปปิ้ง', 'Shopping', ['ช้อปปิ้ง', 'ซื้อของ', 'ห้าง', 'ของใช้', 'shopping', 'shopee', 'lazada', '7-eleven', 'เซเว่น', 'mall']],
      ['clothing', '👕', 'เสื้อผ้า', 'Clothing', ['เสื้อผ้า', 'เสื้อ', 'กางเกง', 'รองเท้า', 'clothes', 'clothing', 'shoes', 'shirt']],
      ['entertainment', '🎬', 'บันเทิง', 'Entertainment', ['ดูหนัง', 'หนัง', 'เกม', 'คอนเสิร์ต', 'ผับ', 'บาร์', 'เบียร์', 'เหล้า', 'คาราโอเกะ', 'movie', 'cinema', 'game', 'concert', 'bar', 'beer', 'karaoke']],
      ['travel', '✈️', 'ท่องเที่ยว', 'Travel', ['เที่ยว', 'ท่องเที่ยว', 'ตั๋วเครื่องบิน', 'ทัวร์', 'travel', 'flight', 'tour', 'trip']],
      ['hotels', '🏨', 'โรงแรม/ที่พัก', 'Hotels', ['โรงแรม', 'ที่พัก', 'รีสอร์ท', 'hotel', 'resort', 'airbnb', 'agoda', 'booking']],
      ['gifts', '🎁', 'ของขวัญ', 'Gifts', ['ของขวัญ', 'ใส่ซอง', 'ทำบุญ', 'gift', 'present', 'donation']],
      ['pets', '🐶', 'สัตว์เลี้ยง', 'Pets', ['สัตว์เลี้ยง', 'อาหารสุนัข', 'อาหารแมว', 'สัตวแพทย์', 'หมา', 'แมว', 'pet', 'dog', 'cat', 'vet']],
      ['subscriptions', '🔁', 'สมัครสมาชิก', 'Subscriptions', ['netflix', 'spotify', 'youtube premium', 'icloud', 'disney', 'hbo', 'สมัครสมาชิก', 'ค่าสมาชิกรายเดือน', 'subscription', 'apple music', 'google one']],
    ]],
  ['business', '💼', '#f2a600', '#d28e05', 'ธุรกิจ', 'Business', 'business',
    ['ธุรกิจ', 'business'], [
      ['bizops', '🏢', 'ค่าดำเนินงาน', 'Operating expenses', ['ค่าดำเนินงาน', 'ค่าแรง', 'เงินเดือนพนักงาน', 'ค่าไฟออฟฟิศ', 'operating', 'wage', 'payroll', 'rent office']],
      ['bizproject', '📐', 'ค่าใช้จ่ายโปรเจกต์', 'Project expenses', ['ต้นทุนงาน', 'วัสดุ', 'project expense', 'material']],
      ['bizequip', '🧰', 'อุปกรณ์ธุรกิจ', 'Equipment', ['อุปกรณ์ธุรกิจ', 'business equipment']],
      ['marketing', '📣', 'การตลาด', 'Marketing', ['โฆษณา', 'ยิงแอด', 'การตลาด', 'ads', 'facebook ads', 'marketing', 'advertising']],
      ['biztransport', '🚚', 'ค่าขนส่ง', 'Transportation', ['ค่าขนส่ง', 'ขนส่ง', 'ค่าส่ง', 'shipping', 'logistics', 'freight']],
    ]],
];
const INC = [
  ['salary', '💼', 'เงินเดือน', 'Salary', ['เงินเดือน', 'ค่าจ้าง', 'salary', 'paycheck', 'wage']],
  ['sidework', '🧑‍💻', 'งานเสริม/ฟรีแลนซ์', 'Side income', ['งานเสริม', 'ฟรีแลนซ์', 'freelance', 'side job', 'gig']],
  ['invest', '📈', 'ผลตอบแทนลงทุน', 'Investment returns', ['ปันผล', 'ดอกเบี้ย', 'กำไร', 'dividend', 'interest', 'profit']],
  ['allowance', '🎁', 'เงินที่ได้รับ', 'Allowance & gifts', ['ค่าขนม', 'เงินจากพ่อ', 'เงินจากแม่', 'ให้เงิน', 'allowance', 'pocket money', 'gift money']],
  ['bizrevenue', '🏢', 'รายได้ธุรกิจ', 'Business revenue', ['รายได้ธุรกิจ', 'ยอดขาย', 'ขายสินค้า', 'ขายได้', 'business revenue', 'sales', 'revenue', 'sold']],
  ['incother', '💰', 'รายได้อื่นๆ', 'Other income', ['โบนัส', 'คืนเงิน', 'เงินคืน', 'bonus', 'refund', 'cashback']],
];

export function defaultCategories() {
  const out = [];
  let order = 0;
  for (const [id, icon, color, colorDark, th, en, scope, kw, subs] of G) {
    out.push({ id, parentId: null, kind: 'expense', icon, color, colorDark, name: { th, en }, scope, keywords: kw, order: order++, builtin: true });
    for (const [slug, sIcon, sTh, sEn, skw] of subs)
      out.push({ id: `${id}_${slug}`, parentId: id, kind: 'expense', icon: sIcon, color, colorDark, name: { th: sTh, en: sEn }, scope, keywords: skw, order: order++, builtin: true });
  }
  out.push({ id: 'income', parentId: null, kind: 'income', icon: '💰', color: '#257de0', colorDark: '#338ced', name: { th: 'รายได้', en: 'Income' }, scope: 'personal', keywords: ['รายได้', 'income'], order: order++, builtin: true });
  for (const [slug, icon, th, en, kw] of INC)
    out.push({ id: `income_${slug}`, parentId: 'income', kind: 'income', icon, color: '#257de0', colorDark: '#338ced', name: { th, en }, scope: slug === 'bizrevenue' ? 'business' : 'personal', keywords: kw, order: order++, builtin: true });
  out.push({ id: 'other', parentId: null, kind: 'expense', icon: '🧾', color: '#9c9c9c', colorDark: '#9c9c9c', name: { th: 'อื่นๆ', en: 'Other' }, scope: 'personal', keywords: [], order: order++, builtin: true });
  return out;
}
export const DEFAULT_SETTINGS = {
  id: 'main', lang: 'th', buddhist: true, hideAmounts: false, weekStart: 1, theme: 'auto', currency: 'THB',
  scopeView: 'personal', notifyBudgets: true, onboarded: false, name: '', defaultAccountId: null, learned: {}, favorites: [], accent: 'blue', wallpaper: 'none', wallImage: null, wallShow: 0.6, textSize: 'm', avatar: null, avatarEmoji: null, startTab: 'today', schemaVersion: SCHEMA_VERSION,
};
export const SUGGESTED_ACCOUNTS = [
  ['bank', 'KBank', 'กสิกรไทย'], ['bank', 'SCB', 'ไทยพาณิชย์'], ['bank', 'Bangkok Bank', 'กรุงเทพ'], ['bank', 'Krungthai', 'กรุงไทย'],
  ['wallet', 'TrueMoney', 'ทรูมันนี่'], ['credit', 'Credit card', 'บัตรเครดิต'], ['savings', 'Savings', 'ออมทรัพย์'],
];
