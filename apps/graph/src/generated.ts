import type { GraphQLResolveInfo, GraphQLScalarType, GraphQLScalarTypeConfig } from 'graphql';
import type { SettingsRows } from './settings.ts';
import type { Context } from './server.ts';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Omit<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>;
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  DateTime: { input: string; output: string; }
};

export type Account = {
  __typename?: 'Account';
  ending: Scalars['String']['output'];
  holder: Scalars['String']['output'];
  /** Payouts pause after a change of account, which limits the damage if someone took over the login. */
  pausedUntil?: Maybe<Scalars['DateTime']['output']>;
  status: AccountStatus;
};

export type AccountStatus =
  | 'ACTIVE'
  | 'IN_REVIEW';

export type Action =
  | 'CONFIRM_DETAILS'
  | 'REPLACE_ACCOUNT'
  | 'SET_SCHEDULE'
  | 'UPDATE_PROFILE';

export type Activity = {
  __typename?: 'Activity';
  action: Action;
  actor: Scalars['String']['output'];
  at: Scalars['DateTime']['output'];
  fields: Array<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
};

/** Everything that can happen is part of the type. GraphQL errors are left for failures nobody planned for. */
export type ChangeResult = Conflict | NotAllowed | Rejected | Saved | StepUpRequired;

export type ConfirmDetails = {
  key: Scalars['ID']['input'];
};

export type Confirmation = {
  __typename?: 'Confirmation';
  dueAt: Scalars['DateTime']['output'];
  overdue: Scalars['Boolean']['output'];
};

export type Conflict = {
  __typename?: 'Conflict';
  settings: Settings;
};

export type FieldInput = {
  field: Scalars['String']['input'];
  value: Scalars['String']['input'];
};

export type FieldProblem = {
  __typename?: 'FieldProblem';
  field: Scalars['String']['output'];
  problem: Problem;
};

export type FieldValue = {
  __typename?: 'FieldValue';
  field: Scalars['String']['output'];
  value: Scalars['String']['output'];
};

export type Merchant = {
  __typename?: 'Merchant';
  country: Scalars['String']['output'];
  currency: Scalars['String']['output'];
  id: Scalars['ID']['output'];
};

export type Mutation = {
  __typename?: 'Mutation';
  confirmDetails: ChangeResult;
  replaceAccount: ChangeResult;
  setSchedule: ChangeResult;
  updateProfile: ChangeResult;
};


export type MutationConfirmDetailsArgs = {
  input: ConfirmDetails;
};


export type MutationReplaceAccountArgs = {
  input: ReplaceAccount;
};


export type MutationSetScheduleArgs = {
  input: SetSchedule;
};


export type MutationUpdateProfileArgs = {
  input: UpdateProfile;
};

export type NotAllowed = {
  __typename?: 'NotAllowed';
  role: Role;
};

export type Payouts = {
  __typename?: 'Payouts';
  account: Account;
  schedule: Schedule;
  version: Scalars['Int']['output'];
};

export type Problem =
  | 'checksum'
  | 'format'
  | 'required'
  | 'tooLong';

export type Profile = {
  __typename?: 'Profile';
  /** Which fields exist depends on the country, so a new country needs no schema change. */
  address: Array<FieldValue>;
  legalName: Scalars['String']['output'];
  /** Set while a new legal name is checked. Until then the old one stays in use. */
  legalNameInReview?: Maybe<Scalars['String']['output']>;
  supportEmail: Scalars['String']['output'];
  taxIdEnding: Scalars['String']['output'];
  tradingName: Scalars['String']['output'];
  version: Scalars['Int']['output'];
};

export type Query = {
  __typename?: 'Query';
  settings: Settings;
};

export type Rejected = {
  __typename?: 'Rejected';
  problems: Array<FieldProblem>;
};

export type ReplaceAccount = {
  bank: Array<FieldInput>;
  holder: Scalars['String']['input'];
  key: Scalars['ID']['input'];
  version: Scalars['Int']['input'];
};

export type Role =
  | 'FINANCE'
  | 'OWNER'
  | 'VIEWER';

export type Saved = {
  __typename?: 'Saved';
  /** True if the change waits for a check by the risk team. */
  inReview: Scalars['Boolean']['output'];
  settings: Settings;
};

export type Schedule =
  | 'DAILY'
  | 'MONTHLY'
  | 'WEEKLY';

export type SetSchedule = {
  key: Scalars['ID']['input'];
  schedule: Schedule;
  version: Scalars['Int']['input'];
};

export type Settings = {
  __typename?: 'Settings';
  /** Newest first. Sensitive values never appear here. */
  activity: Array<Activity>;
  /** Regulation in most countries asks merchants to confirm their details regularly. */
  confirmation: Confirmation;
  merchant: Merchant;
  payouts: Payouts;
  profile: Profile;
  viewer: Viewer;
};


export type SettingsActivityArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
};

/** The user has to enter a code from the authenticator app first. */
export type StepUpRequired = {
  __typename?: 'StepUpRequired';
  validForMinutes: Scalars['Int']['output'];
};

export type UpdateProfile = {
  address: Array<FieldInput>;
  /** Chosen by the client and the same for every retry, so a change is never applied twice. */
  key: Scalars['ID']['input'];
  legalName: Scalars['String']['input'];
  supportEmail: Scalars['String']['input'];
  /** Leave out to keep the current one. */
  taxId?: InputMaybe<Scalars['String']['input']>;
  tradingName: Scalars['String']['input'];
  /** The version the user was looking at. If somebody else saved in between, the result is a Conflict. */
  version: Scalars['Int']['input'];
};

export type Viewer = {
  __typename?: 'Viewer';
  name: Scalars['String']['output'];
  role: Role;
};



export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;



/** Mapping of union types */
export type ResolversUnionTypes<_RefType extends Record<string, unknown>> = {
  ChangeResult:
    | ( Omit<Conflict, 'settings'> & { settings: _RefType['Settings'] } )
    | ( NotAllowed )
    | ( Rejected )
    | ( Omit<Saved, 'settings'> & { settings: _RefType['Settings'] } )
    | ( StepUpRequired )
  ;
};


/** Mapping between all available schema types and the resolvers types */
export type ResolversTypes = {
  Account: ResolverTypeWrapper<Account>;
  AccountStatus: AccountStatus;
  Action: Action;
  Activity: ResolverTypeWrapper<Activity>;
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  ChangeResult: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['ChangeResult']>;
  ConfirmDetails: ConfirmDetails;
  Confirmation: ResolverTypeWrapper<Confirmation>;
  Conflict: ResolverTypeWrapper<Omit<Conflict, 'settings'> & { settings: ResolversTypes['Settings'] }>;
  DateTime: ResolverTypeWrapper<Scalars['DateTime']['output']>;
  FieldInput: FieldInput;
  FieldProblem: ResolverTypeWrapper<FieldProblem>;
  FieldValue: ResolverTypeWrapper<FieldValue>;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  Merchant: ResolverTypeWrapper<Merchant>;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  NotAllowed: ResolverTypeWrapper<NotAllowed>;
  Payouts: ResolverTypeWrapper<Payouts>;
  Problem: Problem;
  Profile: ResolverTypeWrapper<Profile>;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  Rejected: ResolverTypeWrapper<Rejected>;
  ReplaceAccount: ReplaceAccount;
  Role: Role;
  Saved: ResolverTypeWrapper<Omit<Saved, 'settings'> & { settings: ResolversTypes['Settings'] }>;
  Schedule: Schedule;
  SetSchedule: SetSchedule;
  Settings: ResolverTypeWrapper<SettingsRows>;
  StepUpRequired: ResolverTypeWrapper<StepUpRequired>;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  UpdateProfile: UpdateProfile;
  Viewer: ResolverTypeWrapper<Viewer>;
};

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = {
  Account: Account;
  Activity: Activity;
  Boolean: Scalars['Boolean']['output'];
  ChangeResult: ResolversUnionTypes<ResolversParentTypes>['ChangeResult'];
  ConfirmDetails: ConfirmDetails;
  Confirmation: Confirmation;
  Conflict: Omit<Conflict, 'settings'> & { settings: ResolversParentTypes['Settings'] };
  DateTime: Scalars['DateTime']['output'];
  FieldInput: FieldInput;
  FieldProblem: FieldProblem;
  FieldValue: FieldValue;
  ID: Scalars['ID']['output'];
  Int: Scalars['Int']['output'];
  Merchant: Merchant;
  Mutation: Record<PropertyKey, never>;
  NotAllowed: NotAllowed;
  Payouts: Payouts;
  Profile: Profile;
  Query: Record<PropertyKey, never>;
  Rejected: Rejected;
  ReplaceAccount: ReplaceAccount;
  Saved: Omit<Saved, 'settings'> & { settings: ResolversParentTypes['Settings'] };
  SetSchedule: SetSchedule;
  Settings: SettingsRows;
  StepUpRequired: StepUpRequired;
  String: Scalars['String']['output'];
  UpdateProfile: UpdateProfile;
  Viewer: Viewer;
};

export type AccountResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Account'] = ResolversParentTypes['Account']> = {
  ending?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  holder?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  pausedUntil?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['AccountStatus'], ParentType, ContextType>;
};

export type ActivityResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Activity'] = ResolversParentTypes['Activity']> = {
  action?: Resolver<ResolversTypes['Action'], ParentType, ContextType>;
  actor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  at?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  fields?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
};

export type ChangeResultResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ChangeResult'] = ResolversParentTypes['ChangeResult']> = {
  __resolveType: TypeResolveFn<'Conflict' | 'NotAllowed' | 'Rejected' | 'Saved' | 'StepUpRequired', ParentType, ContextType>;
};

export type ConfirmationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Confirmation'] = ResolversParentTypes['Confirmation']> = {
  dueAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  overdue?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type ConflictResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Conflict'] = ResolversParentTypes['Conflict']> = {
  settings?: Resolver<ResolversTypes['Settings'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export interface DateTimeScalarConfig extends GraphQLScalarTypeConfig<ResolversTypes['DateTime'], any> {
  name: 'DateTime';
}

export type FieldProblemResolvers<ContextType = Context, ParentType extends ResolversParentTypes['FieldProblem'] = ResolversParentTypes['FieldProblem']> = {
  field?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  problem?: Resolver<ResolversTypes['Problem'], ParentType, ContextType>;
};

export type FieldValueResolvers<ContextType = Context, ParentType extends ResolversParentTypes['FieldValue'] = ResolversParentTypes['FieldValue']> = {
  field?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type MerchantResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Merchant'] = ResolversParentTypes['Merchant']> = {
  country?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
};

export type MutationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Mutation'] = ResolversParentTypes['Mutation']> = {
  confirmDetails?: Resolver<ResolversTypes['ChangeResult'], ParentType, ContextType, RequireFields<MutationConfirmDetailsArgs, 'input'>>;
  replaceAccount?: Resolver<ResolversTypes['ChangeResult'], ParentType, ContextType, RequireFields<MutationReplaceAccountArgs, 'input'>>;
  setSchedule?: Resolver<ResolversTypes['ChangeResult'], ParentType, ContextType, RequireFields<MutationSetScheduleArgs, 'input'>>;
  updateProfile?: Resolver<ResolversTypes['ChangeResult'], ParentType, ContextType, RequireFields<MutationUpdateProfileArgs, 'input'>>;
};

export type NotAllowedResolvers<ContextType = Context, ParentType extends ResolversParentTypes['NotAllowed'] = ResolversParentTypes['NotAllowed']> = {
  role?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type PayoutsResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Payouts'] = ResolversParentTypes['Payouts']> = {
  account?: Resolver<ResolversTypes['Account'], ParentType, ContextType>;
  schedule?: Resolver<ResolversTypes['Schedule'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type ProfileResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Profile'] = ResolversParentTypes['Profile']> = {
  address?: Resolver<Array<ResolversTypes['FieldValue']>, ParentType, ContextType>;
  legalName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  legalNameInReview?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  supportEmail?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  taxIdEnding?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  tradingName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type QueryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = {
  settings?: Resolver<ResolversTypes['Settings'], ParentType, ContextType>;
};

export type RejectedResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Rejected'] = ResolversParentTypes['Rejected']> = {
  problems?: Resolver<Array<ResolversTypes['FieldProblem']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type SavedResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Saved'] = ResolversParentTypes['Saved']> = {
  inReview?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  settings?: Resolver<ResolversTypes['Settings'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type SettingsResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Settings'] = ResolversParentTypes['Settings']> = {
  activity?: Resolver<Array<ResolversTypes['Activity']>, ParentType, ContextType, RequireFields<SettingsActivityArgs, 'first'>>;
  confirmation?: Resolver<ResolversTypes['Confirmation'], ParentType, ContextType>;
  merchant?: Resolver<ResolversTypes['Merchant'], ParentType, ContextType>;
  payouts?: Resolver<ResolversTypes['Payouts'], ParentType, ContextType>;
  profile?: Resolver<ResolversTypes['Profile'], ParentType, ContextType>;
  viewer?: Resolver<ResolversTypes['Viewer'], ParentType, ContextType>;
};

export type StepUpRequiredResolvers<ContextType = Context, ParentType extends ResolversParentTypes['StepUpRequired'] = ResolversParentTypes['StepUpRequired']> = {
  validForMinutes?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type ViewerResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Viewer'] = ResolversParentTypes['Viewer']> = {
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  role?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
};

export type Resolvers<ContextType = Context> = {
  Account?: AccountResolvers<ContextType>;
  Activity?: ActivityResolvers<ContextType>;
  ChangeResult?: ChangeResultResolvers<ContextType>;
  Confirmation?: ConfirmationResolvers<ContextType>;
  Conflict?: ConflictResolvers<ContextType>;
  DateTime?: GraphQLScalarType;
  FieldProblem?: FieldProblemResolvers<ContextType>;
  FieldValue?: FieldValueResolvers<ContextType>;
  Merchant?: MerchantResolvers<ContextType>;
  Mutation?: MutationResolvers<ContextType>;
  NotAllowed?: NotAllowedResolvers<ContextType>;
  Payouts?: PayoutsResolvers<ContextType>;
  Profile?: ProfileResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
  Rejected?: RejectedResolvers<ContextType>;
  Saved?: SavedResolvers<ContextType>;
  Settings?: SettingsResolvers<ContextType>;
  StepUpRequired?: StepUpRequiredResolvers<ContextType>;
  Viewer?: ViewerResolvers<ContextType>;
};

