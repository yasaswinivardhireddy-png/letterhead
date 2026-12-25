/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type AccountStatus =
  | 'ACTIVE'
  | 'IN_REVIEW';

export type FieldInput = {
  field: string;
  value: string;
};

export type Problem =
  | 'checksum'
  | 'format'
  | 'required'
  | 'tooLong';

export type ReplaceAccount = {
  bank: Array<FieldInput>;
  holder: string;
  key: string | number;
  version: number;
};

export type Role =
  | 'FINANCE'
  | 'OWNER'
  | 'VIEWER';

export type Schedule =
  | 'DAILY'
  | 'MONTHLY'
  | 'WEEKLY';

export type SetSchedule = {
  key: string | number;
  schedule: Schedule;
  version: number;
};

export type PayoutSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type PayoutSettingsQuery = { settings: { merchant: { country: string, currency: string }, viewer: { role: Role }, payouts: { version: number, schedule: Schedule, account: { holder: string, ending: string, status: AccountStatus, pausedUntil: string | null } } } };

export type ReplaceAccountMutationVariables = Exact<{
  input: ReplaceAccount;
}>;


export type ReplaceAccountMutation = { replaceAccount:
    | { __typename: 'Conflict', settings: { merchant: { country: string, currency: string }, viewer: { role: Role }, payouts: { version: number, schedule: Schedule, account: { holder: string, ending: string, status: AccountStatus, pausedUntil: string | null } } } }
    | { __typename: 'NotAllowed' }
    | { __typename: 'Rejected', problems: Array<{ field: string, problem: Problem }> }
    | { __typename: 'Saved', inReview: boolean, settings: { merchant: { country: string, currency: string }, viewer: { role: Role }, payouts: { version: number, schedule: Schedule, account: { holder: string, ending: string, status: AccountStatus, pausedUntil: string | null } } } }
    | { __typename: 'StepUpRequired' }
   };

export type SetScheduleMutationVariables = Exact<{
  input: SetSchedule;
}>;


export type SetScheduleMutation = { setSchedule:
    | { __typename: 'Conflict', settings: { merchant: { country: string, currency: string }, viewer: { role: Role }, payouts: { version: number, schedule: Schedule, account: { holder: string, ending: string, status: AccountStatus, pausedUntil: string | null } } } }
    | { __typename: 'NotAllowed' }
    | { __typename: 'Rejected', problems: Array<{ field: string, problem: Problem }> }
    | { __typename: 'Saved', inReview: boolean, settings: { merchant: { country: string, currency: string }, viewer: { role: Role }, payouts: { version: number, schedule: Schedule, account: { holder: string, ending: string, status: AccountStatus, pausedUntil: string | null } } } }
    | { __typename: 'StepUpRequired' }
   };

export type PayoutPartsFragment = { merchant: { country: string, currency: string }, viewer: { role: Role }, payouts: { version: number, schedule: Schedule, account: { holder: string, ending: string, status: AccountStatus, pausedUntil: string | null } } };

type ChangeParts_Conflict_Fragment = { __typename: 'Conflict', settings: { merchant: { country: string, currency: string }, viewer: { role: Role }, payouts: { version: number, schedule: Schedule, account: { holder: string, ending: string, status: AccountStatus, pausedUntil: string | null } } } };

type ChangeParts_NotAllowed_Fragment = { __typename: 'NotAllowed' };

type ChangeParts_Rejected_Fragment = { __typename: 'Rejected', problems: Array<{ field: string, problem: Problem }> };

type ChangeParts_Saved_Fragment = { __typename: 'Saved', inReview: boolean, settings: { merchant: { country: string, currency: string }, viewer: { role: Role }, payouts: { version: number, schedule: Schedule, account: { holder: string, ending: string, status: AccountStatus, pausedUntil: string | null } } } };

type ChangeParts_StepUpRequired_Fragment = { __typename: 'StepUpRequired' };

export type ChangePartsFragment =
  | ChangeParts_Conflict_Fragment
  | ChangeParts_NotAllowed_Fragment
  | ChangeParts_Rejected_Fragment
  | ChangeParts_Saved_Fragment
  | ChangeParts_StepUpRequired_Fragment
;

export const PayoutSettings = { name: "PayoutSettings", kind: "query", id: "a1724e461f2dbbdf11f979ea676b7a59b2b8e744ff93757ffe3cc857b804c42e" } as { name: string; kind: "query" | "mutation"; id: string; types?: (v: PayoutSettingsQueryVariables) => PayoutSettingsQuery };
export const ReplaceAccount = { name: "ReplaceAccount", kind: "mutation", id: "f824d5e86b33f430301f488cf7cea15c349fbdc9a607be1405b5c59a4d0c6c28" } as { name: string; kind: "query" | "mutation"; id: string; types?: (v: ReplaceAccountMutationVariables) => ReplaceAccountMutation };
export const SetSchedule = { name: "SetSchedule", kind: "mutation", id: "25c26a943b4bef71b87fb2da74a750b11681d2c019525babf7c9a2af50192009" } as { name: string; kind: "query" | "mutation"; id: string; types?: (v: SetScheduleMutationVariables) => SetScheduleMutation };