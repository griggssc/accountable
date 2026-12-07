import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Field } from "../../components/Field";
import { FormDialog } from "../../components/FormDialog";
import { WEBSITE_MESSAGE, isWebsite } from "../../lib/validate";
import { useSaveOrganization, type Organization, type OrganizationDetail } from "../queries";
import { showSaveError } from "./server-errors";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name"),
  website: z
    .string()
    .trim()
    .refine((value) => value === "" || isWebsite(value), WEBSITE_MESSAGE),
  industry: z.string().trim(),
  notes: z.string().trim(),
});

type Values = z.infer<typeof schema>;

type Props = {
  record?: Organization;
  defaultName?: string;
  onClose: () => void;
  onSaved?: (saved: OrganizationDetail) => void;
};

export function OrganizationForm({ record, defaultName, onClose, onSaved }: Props) {
  const save = useSaveOrganization(record?.id);
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: record?.name ?? defaultName ?? "",
      website: record?.website ?? "",
      industry: record?.industry ?? "",
      notes: record?.notes ?? "",
    },
  });

  async function submit(values: Values) {
    try {
      const saved = await save.mutateAsync({
        name: values.name,
        website: values.website || null,
        industry: values.industry || null,
        notes: values.notes || null,
      });
      toast.success("Organization saved.");
      onSaved?.(saved);
      onClose();
    } catch (error) {
      showSaveError(error, { setError, getValues });
    }
  }

  return (
    <FormDialog
      title={record ? "Edit organization" : "Add organization"}
      submitLabel="Save organization"
      pending={save.isPending}
      onClose={onClose}
      onSubmit={handleSubmit(submit)}
    >
      <Field label="Name" htmlFor="organization-name" error={errors.name}>
        <input id="organization-name" className="input" aria-invalid={!!errors.name} {...register("name")} />
      </Field>
      <Field label="Website" htmlFor="organization-website" error={errors.website}>
        <input id="organization-website" className="input" aria-invalid={!!errors.website} {...register("website")} />
      </Field>
      <Field label="Industry" htmlFor="organization-industry" error={errors.industry}>
        <input id="organization-industry" className="input" {...register("industry")} />
      </Field>
      <Field label="Notes" htmlFor="organization-notes" error={errors.notes}>
        <textarea id="organization-notes" rows={3} className="input" {...register("notes")} />
      </Field>
    </FormDialog>
  );
}
