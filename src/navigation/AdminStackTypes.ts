export type AdminStackParamList = {
  AdminHome: undefined;
  StudentAccount: undefined;
  StudentLogin: undefined;
  StudentSignup: { role?: 'student' | 'parent' } | undefined;
  StudentApproval: undefined;
  StudentSettings: undefined;
  /** 개인정보처리방침 (설정·로그인·가입에서 진입) */
  Privacy: undefined;
};
