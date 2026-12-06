export type AdminStackParamList = {
  AdminHome: undefined;
  StudentAccount: undefined;
  StudentLogin: undefined;
  StudentSignup: { role?: 'student' | 'parent' } | undefined;
  StudentApproval: undefined;
  StudentSettings: undefined;
};
