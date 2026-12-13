// New Chess Order — interface language (English or Arabic) for the first screen, sign-in and player profile.
// The choice is remembered on this device. Arabic screens are laid out right to left.

const KEY = 'nco-lang';
let current = (() => { try { return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en'; } catch { return 'en'; } })();

export const lang = () => current;
export const isAr = () => current === 'ar';
export const dir = () => (current === 'ar' ? 'rtl' : 'ltr');
export function setLang(l) {
  current = l === 'ar' ? 'ar' : 'en';
  try { localStorage.setItem(KEY, current); } catch { /* storage unavailable */ }
}

// Arabic numerals stay Western (1, 2, 3) to match the clocks, ratings and move lists.
const S = {
  en: {
    language: 'Language',
    title: 'New Chess Order',
    lede: 'Win forts with ten-minute chess battles, bargain with rival lords, and rule the realm.',
    seasonDay: 'Season {s}, day {d}',
    dayN: 'Day {d}',
    cont: 'Continue',
    orNew: 'Or create a new profile. Starting again replaces your saved game.',
    you: 'You',
    yourName: 'Your name',
    namePh: 'For example, Hamza',
    needName: 'Enter your name (2 to 24 characters).',
    players: 'Registered players',
    counting: 'Counting players…',
    signedInAs: 'Signed in as {n}',
    signOut: 'Sign out',
    signOutQ: 'Sign out?',
    signOutLede: 'Your realm stays saved on this device. Sign in again to play online or to register a new realm.',
    cancel: 'Cancel',
    signedOut: 'Signed out.',
    signRealmTitle: 'Sign in to register your realm',
    signRealmLede: 'Your account keeps your realm and your online rating. Every registered player is counted in the homeland totals.',
    regFail: 'Your realm could not be registered online ({e}). You can still play on this device.',
    offlineStart: 'No connection to the accounts service, so your realm starts on this device only. Sign in later to play online.',
    emblem: 'Emblem',
    banner: 'Banner colour',
    colour: 'Colour {c}',
    level: 'Level',
    createProfile: 'Create profile',
    playFriend: 'Play a friend online',
    homeTitle: 'Choose your homeland',
    homeLede: 'You start with one humble fort there. Regions change the look of forts, boards and pieces, never the chess rules.',
    back: 'Back',
    raise: 'Raise my banner here',
    welcome: 'You receive {f}, a humble fort. Raise it from here.',
    // sign-in
    playOnline: 'Play online',
    connecting: 'Connecting…',
    joining: 'Joining the game…',
    notOn: 'Online play is not switched on for this copy of the game. It works on your own website once Firebase is connected: fill in firebase-config.js and deploy. Practice and the realm campaign still work offline.',
    noConnect: 'Could not connect ({e}). Check your internet connection and try again.',
    noProfile: 'Could not load your profile ({e}).',
    signTitle: 'Sign in to play online',
    signLede: 'Your account keeps your player profile, rating and games, on any device.',
    google: 'Continue with Google',
    orEmail: 'or with email',
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    createAccount: 'Create account',
    forgot: 'Forgot password?',
    typeEmail: 'Type your email above first, then press Forgot password.',
    resetSent: 'Password reset email sent. Check your inbox.',
    // profile
    profFirst: 'Create your player profile',
    profEdit: 'Edit your profile',
    profFirstLede: 'This is how other players see you. Everyone starts with a rating of 1200.',
    profEditLede: 'Your new look shows in games you start from now on.',
    playerName: 'Player name',
    save: 'Save',
    nameLen: 'Use a name of 2 to 24 characters.',
    saveFail: 'Could not save ({e}).',
    // sign-in errors
    eCred: 'That email and password do not match an account.',
    eInUse: 'An account with this email already exists. Sign in instead.',
    eWeak: 'Use a password of at least 6 characters.',
    eEmail: 'That email address does not look right.',
    ePopupClosed: 'The sign-in window was closed before finishing.',
    ePopupBlocked: 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
    eDomain: 'This web address is not yet allowed to sign in. Add it under Authentication > Settings > Authorized domains.',
    eMethod: 'This sign-in method is not switched on yet in Firebase Authentication.',
    eNetwork: 'No connection. Check your internet and try again.',
    eMany: 'Too many attempts. Wait a minute and try again.',
    eOther: 'Something went wrong: {e}',
  },
  ar: {
    language: 'اللغة',
    title: 'النظام الجديد للشطرنج',
    lede: 'اكسب الحصون في معارك شطرنج من عشر دقائق، وفاوض الأمراء المنافسين، واحكم المملكة.',
    seasonDay: 'الموسم {s}، اليوم {d}',
    dayN: 'اليوم {d}',
    cont: 'متابعة',
    orNew: 'أو أنشئ ملفًا جديدًا. البدء من جديد يستبدل لعبتك المحفوظة.',
    you: 'أنت',
    yourName: 'اسمك',
    namePh: 'مثلًا: حمزة',
    needName: 'اكتب اسمك (من 2 إلى 24 حرفًا).',
    players: 'اللاعبون المسجّلون',
    counting: 'جارٍ عدّ اللاعبين…',
    signedInAs: 'مسجّل الدخول باسم {n}',
    signOut: 'تسجيل الخروج',
    signOutQ: 'تسجيل الخروج؟',
    signOutLede: 'تبقى مملكتك محفوظة على هذا الجهاز. سجّل الدخول مجددًا للعب عبر الإنترنت أو لتسجيل مملكة جديدة.',
    cancel: 'إلغاء',
    signedOut: 'تم تسجيل الخروج.',
    signRealmTitle: 'سجّل الدخول لتسجيل مملكتك',
    signRealmLede: 'يحفظ حسابك مملكتك وتصنيفك عبر الإنترنت. يُحسب كل لاعب مسجّل في أعداد اللاعبين لكل موطن.',
    regFail: 'تعذّر تسجيل مملكتك عبر الإنترنت ({e}). يمكنك اللعب على هذا الجهاز.',
    offlineStart: 'لا يوجد اتصال بخدمة الحسابات، لذا تبدأ مملكتك على هذا الجهاز فقط. سجّل الدخول لاحقًا للعب عبر الإنترنت.',
    emblem: 'الشعار',
    banner: 'لون الراية',
    colour: 'اللون {c}',
    level: 'المستوى',
    createProfile: 'إنشاء الملف',
    playFriend: 'العب مع صديق عبر الإنترنت',
    homeTitle: 'اختر موطنك',
    homeLede: 'تبدأ هناك بحصن متواضع واحد. تغيّر المنطقة شكل الحصون والرقعة والقطع، ولا تغيّر قواعد الشطرنج أبدًا.',
    back: 'رجوع',
    raise: 'ارفع رايتي هنا',
    welcome: 'حصلت على {f}، حصن متواضع. ابدأ البناء من هنا.',
    playOnline: 'العب عبر الإنترنت',
    connecting: 'جارٍ الاتصال…',
    joining: 'جارٍ الانضمام إلى اللعبة…',
    notOn: 'اللعب عبر الإنترنت غير مفعّل في هذه النسخة من اللعبة. يعمل على موقعك بعد ربط Firebase: املأ ملف firebase-config.js ثم انشر الموقع. التدريب وحملة المملكة يعملان دون اتصال.',
    noConnect: 'تعذّر الاتصال ({e}). تحقّق من اتصالك بالإنترنت وحاول مجددًا.',
    noProfile: 'تعذّر تحميل ملفك ({e}).',
    signTitle: 'سجّل الدخول للعب عبر الإنترنت',
    signLede: 'يحفظ حسابك ملفك وتصنيفك ومبارياتك على أي جهاز.',
    google: 'المتابعة باستخدام Google',
    orEmail: 'أو بالبريد الإلكتروني',
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    signIn: 'تسجيل الدخول',
    createAccount: 'إنشاء حساب',
    forgot: 'نسيت كلمة المرور؟',
    typeEmail: 'اكتب بريدك الإلكتروني أولًا، ثم اضغط «نسيت كلمة المرور؟».',
    resetSent: 'أرسلنا رسالة لإعادة تعيين كلمة المرور. تفقّد بريدك.',
    profFirst: 'أنشئ ملفك كلاعب',
    profEdit: 'عدّل ملفك',
    profFirstLede: 'هكذا يراك اللاعبون الآخرون. يبدأ الجميع بتصنيف 1200.',
    profEditLede: 'يظهر شكلك الجديد في المباريات التي تبدؤها من الآن.',
    playerName: 'اسم اللاعب',
    save: 'حفظ',
    nameLen: 'اختر اسمًا من 2 إلى 24 حرفًا.',
    saveFail: 'تعذّر الحفظ ({e}).',
    eCred: 'البريد الإلكتروني وكلمة المرور لا يطابقان أي حساب.',
    eInUse: 'يوجد حساب بهذا البريد الإلكتروني. سجّل الدخول بدلًا من ذلك.',
    eWeak: 'استخدم كلمة مرور من 6 أحرف على الأقل.',
    eEmail: 'عنوان البريد الإلكتروني غير صحيح.',
    ePopupClosed: 'أُغلقت نافذة تسجيل الدخول قبل الإكمال.',
    ePopupBlocked: 'منع متصفحك نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة لهذا الموقع وحاول مجددًا.',
    eDomain: 'هذا العنوان غير مسموح له بتسجيل الدخول بعد. أضفه في Authentication > Settings > Authorized domains.',
    eMethod: 'طريقة تسجيل الدخول هذه غير مفعّلة بعد في Firebase Authentication.',
    eNetwork: 'لا يوجد اتصال. تحقّق من الإنترنت وحاول مجددًا.',
    eMany: 'محاولات كثيرة. انتظر دقيقة وحاول مجددًا.',
    eOther: 'حدث خطأ: {e}',
  },
};

// Region and level text for the first screens.
const AR_REGIONS = {
  mountains: { name: 'الجبال', fort: 'حصن حجري', board: 'رقعة ثلجية', pieces: 'قطع منحوتة من الصخر', blurb: 'ثلج وأرز وحجر بارد. تقوم الحصون على الممرات العالية.' },
  seaside: { name: 'مدينة ساحلية', fort: 'أسوار الميناء', board: 'رقعة بالأزرق والأبيض', pieces: 'قطع بطابع بحري', blurb: 'موانئ ومنارات ورياح مالحة من البحر الغربي.' },
  desert: { name: 'الصحراء', fort: 'حصن من الطوب الطيني', board: 'رقعة بلون الرمل', pieces: 'قطع بطابع القوافل', blurb: 'واحات وكثبان ودروب قوافل تحت شمس قاسية.' },
};
const AR_LEVELS = {
  beginner: { name: 'مبتدئ', blurb: 'يفكر الخصوم نقلة واحدة إلى الأمام ويخطئون كثيرًا. يهاجم المنافسون أقل.' },
  intermediate: { name: 'متوسط', blurb: 'يلعب الخصوم بحسب تصنيفهم. معركة عادلة.' },
  advanced: { name: 'متقدم', blurb: 'يحسب الخصوم بعمق ونادرًا ما يخطئون. يهاجم المنافسون أكثر.' },
};
const AR_EMBLEMS = { tower: 'برج', crescent: 'هلال', star: 'نجمة', falcon: 'صقر', lion: 'أسد', horse: 'حصان', swords: 'سيفان', crown: 'تاج', palm: 'نخلة', wave: 'موجة' };

export function t(k, vars = {}) {
  const s = S[current][k] ?? S.en[k] ?? k;
  return s.replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? ''));
}
export const region = (k, r) => (current === 'ar' && AR_REGIONS[k] ? AR_REGIONS[k] : r);
export const levelText = (k, l) => (current === 'ar' && AR_LEVELS[k] ? AR_LEVELS[k] : l);
export const emblemName = e => (current === 'ar' && AR_EMBLEMS[e]) || e;
