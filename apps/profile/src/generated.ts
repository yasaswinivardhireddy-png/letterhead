/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type ConfirmDetails = {
  key: string | number;
};

export type FieldInput = {
  field: string;
  value: string;
};

export type Problem =
  | 'checksum'
  | 'format'
  | 'required'
  | 'tooLong';

export type Role =
  | 'FINANCE'
  | 'OWNER'
  | 'VIEWER';

export type UpdateProfile = {
  address: Array<FieldInput>;
  /** Chosen by the client and the same for every retry, so a change is never applied twice. */
  key: string | number;
  legalName: string;
  supportEmail: string;
  /** Leave out to keep the current one. */
  taxId?: string | null | undefined;
  tradingName: string;
  /** The version the user was looking at. If somebody else saved in between, the result is a Conflict. */
  version: number;
};

export type ProfileSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type ProfileSettingsQuery = { settings: { merchant: { country: string }, viewer: { role: Role }, profile: { version: number, legalName: string, legalNameInReview: string | null, tradingName: string, supportEmail: string, taxIdEnding: string, address: Array<{ field: string, value: string }> }, confirmation: { dueAt: string, overdue: boolean } } };

export type SaveProfileMutationVariables = Exact<{
  input: UpdateProfile;
}>;


export type SaveProfileMutation = { updateProfile:
    | { __typename: 'Conflict', settings: { merchant: { country: string }, viewer: { role: Role }, profile: { version: number, legalName: string, legalNameInReview: string | null, tradingName: string, supportEmail: string, taxIdEnding: string, address: Array<{ field: string, value: string }> }, confirmation: { dueAt: string, overdue: boolean } } }
    | { __typename: 'NotAllowed' }
    | { __typename: 'Rejected', problems: Array<{ field: string, problem: Problem }> }
    | { __typename: 'Saved', inReview: boolean, settings: { merchant: { country: string }, viewer: { role: Role }, profile: { version: number, legalName: string, legalNameInReview: string | null, tradingName: string, supportEmail: string, taxIdEnding: string, address: Array<{ field: string, value: string }> }, confirmation: { dueAt: string, overdue: boolean } } }
    | { __typename: 'StepUpRequired' }
   };

export type ConfirmDetailsMutationVariables = Exact<{
  input: ConfirmDetails;
}>;


export type ConfirmDetailsMutation = { confirmDetails:
    | { __typename: 'Conflict', settings: { merchant: { country: string }, viewer: { role: Role }, profile: { version: number, legalName: string, legalNameInReview: string | null, tradingName: string, supportEmail: string, taxIdEnding: string, address: Array<{ field: string, value: string }> }, confirmation: { dueAt: string, overdue: boolean } } }
    | { __typename: 'NotAllowed' }
    | { __typename: 'Rejected', problems: Array<{ field: string, problem: Problem }> }
    | { __typename: 'Saved', inReview: boolean, settings: { merchant: { country: string }, viewer: { role: Role }, profile: { version: number, legalName: string, legalNameInReview: string | null, tradingName: string, supportEmail: string, taxIdEnding: string, address: Array<{ field: string, value: string }> }, confirmation: { dueAt: string, overdue: boolean } } }
    | { __typename: 'StepUpRequired' }
   };

export type ProfilePartsFragment = { merchant: { country: string }, viewer: { role: Role }, profile: { version: number, legalName: string, legalNameInReview: string | null, tradingName: string, supportEmail: string, taxIdEnding: string, address: Array<{ field: string, value: string }> }, confirmation: { dueAt: string, overdue: boolean } };

type ChangeParts_Conflict_Fragment = { __typename: 'Conflict', settings: { merchant: { country: string }, viewer: { role: Role }, profile: { version: number, legalName: string, legalNameInReview: string | null, tradingName: string, supportEmail: string, taxIdEnding: string, address: Array<{ field: string, value: string }> }, confirmation: { dueAt: string, overdue: boolean } } };

type ChangeParts_NotAllowed_Fragment = { __typename: 'NotAllowed' };

type ChangeParts_Rejected_Fragment = { __typename: 'Rejected', problems: Array<{ field: string, problem: Problem }> };

type ChangeParts_Saved_Fragment = { __typename: 'Saved', inReview: boolean, settings: { merchant: { country: string }, viewer: { role: Role }, profile: { version: number, legalName: string, legalNameInReview: string | null, tradingName: string, supportEmail: string, taxIdEnding: string, address: Array<{ field: string, value: string }> }, confirmation: { dueAt: string, overdue: boolean } } };

type ChangeParts_StepUpRequired_Fragment = { __typename: 'StepUpRequired' };

export type ChangePartsFragment =
  | ChangeParts_Conflict_Fragment
  | ChangeParts_NotAllowed_Fragment
  | ChangeParts_Rejected_Fragment
  | ChangeParts_Saved_Fragment
  | ChangeParts_StepUpRequired_Fragment
;

export const ProfileSettings = { name: "ProfileSettings", kind: "query", id: "a478404f2e3d3aff3529bc4216d92a7193dd56bb273c5ad3e49b7da730f6bf7a" } as { name: string; kind: "query" | "mutation"; id: string; types?: (v: ProfileSettingsQueryVariables) => ProfileSettingsQuery };
export const SaveProfile = { name: "SaveProfile", kind: "mutation", id: "8a0eb9592972aa778a58c2849114aced95f61ec230cf8d1312ec3f314963fff4" } as { name: string; kind: "query" | "mutation"; id: string; types?: (v: SaveProfileMutationVariables) => SaveProfileMutation };
export const ConfirmDetails = { name: "ConfirmDetails", kind: "mutation", id: "045a6d72e5f19344f9260e15b1126185f0a11ca9cff858d7d3ddf9d06b55e69a" } as { name: string; kind: "query" | "mutation"; id: string; types?: (v: ConfirmDetailsMutationVariables) => ConfirmDetailsMutation };