import { z } from "zod";
import { DEVICE_TYPES, STATUSES } from "@/lib/constants";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use a valid date")
  .refine((v) => v === null || !Number.isNaN(Date.parse(v)), "Use a valid date");

const optionalUuid = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.uuid().safeParse(v).success, "Invalid selection");

export const assetSchema = z.object({
  asset_tag: optionalText(40),
  computer_name: optionalText(63),
  serial_number: z.string().trim().min(1, "Serial number is required").max(80),
  model: z.string().trim().min(1, "Model is required").max(120),
  device_type: z.enum(DEVICE_TYPES, { message: "Pick a device type" }),
  status: z.enum(STATUSES, { message: "Pick a status" }),
  assigned_to: optionalUuid,
  date_assigned: optionalDate,
  purchase_date: optionalDate,
  warranty_end: optionalDate,
  notes: optionalText(2000),
});
export type AssetInput = z.infer<typeof assetSchema>;

export const assignSchema = z.object({
  asset_id: z.uuid(),
  person_id: z.uuid({ message: "Pick a person" }),
  kind: z.enum(["assigned", "loaned"]),
  date: optionalDate,
  note: optionalText(1000),
});

export const returnSchema = z.object({
  asset_id: z.uuid(),
  to_status: z.enum(["it_spare", "vanilla", "in_repair", "retired"]),
  note: optionalText(1000),
});

export const personSchema = z.object({
  full_name: z.string().trim().min(1, "Name is required").max(120),
  email: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === "" ? null : v.toLowerCase()))
    .refine((v) => v === null || z.email().safeParse(v).success, "Enter a valid email")
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  employee_no: optionalText(40),
  department_id: optionalUuid,
  is_active: z.boolean().default(true),
});

export const departmentSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
});

const TYPO_DOMAINS = /@(gmail|yahoo|hotmail|outlook)\.(con|cm|co|om|cpm|comm)$|@gmial\.|@gamil\.|@yaho\./i;

export const inviteSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
    confirm_email: z.string().trim().toLowerCase(),
    full_name: z.string().trim().min(1, "Name is required").max(120),
    role: z.enum(["admin", "staff"]),
  })
  .refine((v) => v.email === v.confirm_email, { path: ["confirm_email"], message: "Emails do not match" })
  .refine((v) => !TYPO_DOMAINS.test(v.email), { path: ["email"], message: "Check the email domain for a typo" });

export const passwordSchema = z
  .object({
    password: z.string().min(10, "Use at least 10 characters").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });

export type FieldErrors = Record<string, string>;
export type FormState = { ok?: boolean; message?: string; errors?: FieldErrors } | null;

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** FormData -> plain object of strings (checkboxes become booleans where listed). */
export function formToObject(fd: FormData, booleans: string[] = []) {
  const obj: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") obj[k] = v;
  for (const b of booleans) obj[b] = fd.get(b) === "on" || fd.get(b) === "true";
  return obj;
}

/** Admin adds a team member: either with a temporary password (no email needed) or an invite email. */
export const addMemberSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
    confirm_email: z.string().trim().toLowerCase(),
    full_name: z.string().trim().min(1, "Name is required").max(120),
    role: z.enum(["admin", "staff"]),
    mode: z.enum(["password", "invite"]),
    password: z.string().max(72).optional().default(""),
    confirm_password: z.string().max(72).optional().default(""),
  })
  .refine((v) => v.email === v.confirm_email, { path: ["confirm_email"], message: "Emails do not match" })
  .refine((v) => !TYPO_DOMAINS.test(v.email), { path: ["email"], message: "Check the email domain for a typo" })
  .refine((v) => v.mode === "invite" || v.password.length >= 10, { path: ["password"], message: "Use at least 10 characters" })
  .refine((v) => v.mode === "invite" || v.password === v.confirm_password, { path: ["confirm_password"], message: "Passwords do not match" });

export const resetPasswordSchema = z
  .object({
    user_id: z.uuid(),
    password: z.string().min(10, "Use at least 10 characters").max(72),
    confirm_password: z.string(),
  })
  .refine((v) => v.password === v.confirm_password, { path: ["confirm_password"], message: "Passwords do not match" });

export const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password").max(200),
    password: z.string().min(10, "Use at least 10 characters").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" })
  .refine((v) => v.password !== v.current, { path: ["password"], message: "Pick a password different from the current one" });

export const receiveSchema = z.object({
  items: z
    .array(
      z.object({
        serial: z.string().trim().min(1, "Serial number is required").max(80),
        model: z.string().trim().min(1, "Every ticked item needs a model").max(120),
        device_type: z.enum(DEVICE_TYPES),
        auto_hostname: z.boolean(),
      })
    )
    .min(1, "Tick at least one item")
    .max(1000, "Receive at most 1000 items at a time"),
  status: z.enum(["vanilla", "it_spare"]),
  purchase_date: optionalDate,
  warranty_end: optionalDate,
  notes: optionalText(2000),
});
export type ReceiveInput = z.infer<typeof receiveSchema>;

export const hostnameRuleSchema = z.object({
  device_type: z.enum(DEVICE_TYPES, { message: "Pick a device type" }),
  prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{1,40}$/, "Letters, numbers and dashes only (max 40)"),
  digits: z.coerce.number().int().min(1, "1 to 8").max(8, "1 to 8"),
  next_number: z.coerce.number().int().min(1, "Must be 1 or more").max(99_999_999),
});
