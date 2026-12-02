import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";

export function useRegisterForm(gym, conInvitacion) {
  const { signUp } = useAuth();
  const router = useRouter();

  const [form, setForm] = useState({
    nombres: "",
    apellidos: "",
    email: "",
    password: "",
    confirmPassword: "",
    aceptaTerminos: false,
  });
  const [errorConfirmacion, setErrorConfirmacion] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleChange(campo, valor) {
    if (campo === "password" || campo === "confirmPassword") setErrorConfirmacion("");
    setForm((prev) => ({ ...prev, [campo]: valor }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (form.password !== form.confirmPassword) {
      setErrorConfirmacion("Las contraseñas no coinciden.");
      e.currentTarget.elements.namedItem("confirmPassword")?.focus();
      return;
    }

    if (!form.aceptaTerminos) {
      setError("Debes aceptar los Términos y condiciones y la Política de privacidad para crear la cuenta.");
      e.currentTarget.elements.namedItem("aceptaTerminos")?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await signUp(form.nombres, form.apellidos, form.email, form.password);
      const params = new URLSearchParams({ email: form.email });
      if (conInvitacion) params.set("invitacion", "1");
      else if (gym) params.set("gym", gym);
      router.push(`/verify-otp?${params}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return { form, error, errorConfirmacion, submitting, handleChange, handleSubmit };
}
