import axios from "axios";
import { zodResolver } from "@hookform/resolvers/zod";
import { createUserSchema, updateUserSchema } from "core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, type Resolver } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { UserRow } from "@/types/user";

type UserFormValues = { name: string; email: string; password: string };

type UserFormProps = {
  /** When set, the form edits this user; otherwise it creates a new one. */
  user?: UserRow;
  onSuccess: () => void;
};

/**
 * Create / edit user form. Render it inside a dialog's content so its state is
 * discarded whenever the dialog closes.
 */
export default function UserForm({ user, onSuccess }: UserFormProps) {
  const isEdit = user !== undefined;
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<UserFormValues>({
    resolver: zodResolver(
      isEdit ? updateUserSchema : createUserSchema,
    ) as Resolver<UserFormValues>,
    defaultValues: {
      name: user?.name ?? "",
      email: user?.email ?? "",
      password: "",
    },
  });

  const mutation = useMutation({
    mutationFn: async (values: UserFormValues) => {
      if (isEdit) {
        await axios.patch(`/api/users/${user.id}`, {
          ...values,
          // Blank password means "keep the current one".
          password: values.password || undefined,
        });
      } else {
        await axios.post("/api/users", values);
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      onSuccess();
    },
    onError: (err) => {
      const message =
        axios.isAxiosError(err) && err.response?.data?.error
          ? String(err.response.data.error)
          : `Unable to ${isEdit ? "update" : "create"} user. Please try again.`;
      setError("root", { message });
    },
  });

  return (
    <form
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      noValidate
    >
      <FieldGroup>
        <FieldError>{errors.root?.message}</FieldError>

        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="user-name">Name</FieldLabel>
          <Input
            id="user-name"
            autoComplete="off"
            aria-invalid={!!errors.name}
            {...register("name")}
          />
          <FieldError errors={[errors.name]} />
        </Field>

        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="user-email">Email</FieldLabel>
          <Input
            id="user-email"
            type="email"
            autoComplete="off"
            aria-invalid={!!errors.email}
            {...register("email")}
          />
          <FieldError errors={[errors.email]} />
        </Field>

        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="user-password">Password</FieldLabel>
          <Input
            id="user-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            {...register("password")}
          />
          {isEdit && (
            <FieldDescription>
              Leave blank to keep the current password.
            </FieldDescription>
          )}
          <FieldError errors={[errors.password]} />
        </Field>

        <Button type="submit" disabled={mutation.isPending}>
          {isEdit
            ? mutation.isPending
              ? "Saving..."
              : "Save changes"
            : mutation.isPending
              ? "Creating..."
              : "Create user"}
        </Button>
      </FieldGroup>
    </form>
  );
}
