/** A row of the staff user list */
export class SearchStaffUser {

  staffUserId: number = 0;
  firstName: string;
  middleName?: string;
  lastName: string;
  userName: string;
  aclGroupId: number;
  aclGroupName: string;
  active: boolean;
}

/** What the staff user list is filtered by; empty = any */
export interface StaffUserFilter {
  /** In the first, last or user name */
  text: string;
  aclGroupId: number | null;
  active: boolean | null;
}

export const MIN_PASSWORD_LENGTH = 10;
