"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateWalletSettingsAction } from "@/lib/admin/points-actions";
import { currencyExponent } from "@/lib/wallet/currencies";
import { formatMoney } from "@/lib/wallet/money";
import { pointPrices } from "@/lib/wallet/prices";

export interface WalletSettingsFormValues {
  currency: string;
  /** Null until a price is chosen. */
  buyMinorPerPoint: number | null;
  sellMinorPerPoint: number;
  minWithdrawalPoints: number;
  minStakePoints: number;
  maxStakePoints: number;
  contactInstructions: string;
}

const INTEGER_FIELDS = [
  "buyMinorPerPoint",
  "sellMinorPerPoint",
  "minWithdrawalPoints",
  "minStakePoints",
  "maxStakePoints",
] as const;

type IntegerField = (typeof INTEGER_FIELDS)[number];

/** 0, which is refused, for anything but a whole number: « 12.5 » is not 125. */
function parseInteger(value: string): number {
  const digits = value.replace(/\s/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : 0;
}

export function WalletSettingsForm({
  initial,
}: {
  initial: WalletSettingsFormValues;
}) {
  const router = useRouter();
  const [currency, setCurrency] = useState(initial.currency);
  const [integers, setIntegers] = useState<Record<IntegerField, string>>({
    buyMinorPerPoint: String(initial.buyMinorPerPoint ?? ""),
    sellMinorPerPoint: String(initial.sellMinorPerPoint),
    minWithdrawalPoints: String(initial.minWithdrawalPoints),
    minStakePoints: String(initial.minStakePoints),
    maxStakePoints: String(initial.maxStakePoints),
  });
  const [contactInstructions, setContactInstructions] = useState(
    initial.contactInstructions,
  );
  const [pending, setPending] = useState(false);

  const parsed = {
    currency: currency.trim().toUpperCase(),
    buyMinorPerPoint: integers.buyMinorPerPoint.trim()
      ? parseInteger(integers.buyMinorPerPoint)
      : null,
    sellMinorPerPoint: parseInteger(integers.sellMinorPerPoint),
    minWithdrawalPoints: parseInteger(integers.minWithdrawalPoints),
    minStakePoints: parseInteger(integers.minStakePoints),
    maxStakePoints: parseInteger(integers.maxStakePoints),
    contactInstructions: contactInstructions.trim(),
  };

  const valid =
    /^[A-Z]{3}$/.test(parsed.currency) &&
    parsed.buyMinorPerPoint !== 0 &&
    parsed.sellMinorPerPoint > 0 &&
    parsed.minWithdrawalPoints > 0 &&
    parsed.minStakePoints > 0 &&
    parsed.maxStakePoints >= parsed.minStakePoints;

  const prices = valid ? pointPrices(parsed) : null;
  // USD, EUR… are entered in cents, BIF has none.
  const unit = currencyExponent(parsed.currency) ? `centimes de ${parsed.currency}` : parsed.currency;

  async function submit() {
    if (!valid) return;
    setPending(true);
    const result = await updateWalletSettingsAction(parsed);
    setPending(false);
    if (result.ok) {
      toast.success(result.message);
      router.refresh();
    } else {
      toast.error(result.message);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="settings-currency"
          label="Devise de référence"
          hint="Code ISO à 3 lettres (ex. : BIF). Les points restent en PTS."
        >
          <Input
            id="settings-currency"
            value={currency}
            maxLength={3}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
          />
        </Field>

        <Field
          id="settings-buy"
          label={`Prix d’achat d’un point (${unit})`}
          hint={`${prices ? `${prices.buy}. ` : ""}Un nombre entier. Vide : « Prix pas encore fixé » sur la page Points.`}
        >
          <Input
            id="settings-buy"
            inputMode="numeric"
            value={integers.buyMinorPerPoint}
            onChange={(event) =>
              setIntegers((current) => ({
                ...current,
                buyMinorPerPoint: event.target.value,
              }))
            }
          />
        </Field>

        <Field
          id="settings-sell"
          label={`Prix de retrait d’un point (${unit})`}
          hint={`${prices ? `${prices.sell}. ` : ""}${parsed.minWithdrawalPoints.toLocaleString(
            "fr-FR",
          )} points ≈ ${formatMoney(
            parsed.sellMinorPerPoint * parsed.minWithdrawalPoints,
            parsed.currency || "BIF",
          )}.`}
        >
          <Input
            id="settings-sell"
            inputMode="numeric"
            value={integers.sellMinorPerPoint}
            onChange={(event) =>
              setIntegers((current) => ({
                ...current,
                sellMinorPerPoint: event.target.value,
              }))
            }
          />
        </Field>

        <Field
          id="settings-min-withdrawal"
          label="Retrait minimum (points)"
        >
          <Input
            id="settings-min-withdrawal"
            inputMode="numeric"
            value={integers.minWithdrawalPoints}
            onChange={(event) =>
              setIntegers((current) => ({
                ...current,
                minWithdrawalPoints: event.target.value,
              }))
            }
          />
        </Field>

        <Field id="settings-min-stake" label="Mise minimum (points)">
          <Input
            id="settings-min-stake"
            inputMode="numeric"
            value={integers.minStakePoints}
            onChange={(event) =>
              setIntegers((current) => ({
                ...current,
                minStakePoints: event.target.value,
              }))
            }
          />
        </Field>

        <Field id="settings-max-stake" label="Mise maximum (points)">
          <Input
            id="settings-max-stake"
            inputMode="numeric"
            value={integers.maxStakePoints}
            onChange={(event) =>
              setIntegers((current) => ({
                ...current,
                maxStakePoints: event.target.value,
              }))
            }
          />
        </Field>
      </div>

      <Field
        id="settings-contact"
        label="Instructions de paiement (affichées aux utilisateurs)"
        hint="Numéro, e-mail ou toute consigne pour acheter des points hors application."
      >
        <Textarea
          id="settings-contact"
          value={contactInstructions}
          onChange={(event) => setContactInstructions(event.target.value)}
          rows={4}
          placeholder="Ex. : Envoyez le paiement au +257… puis indiquez la référence ici."
        />
      </Field>

      {prices?.losing && (
        <p
          role="alert"
          className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-sm"
        >
          <strong>Attention : vous perdez de l’argent avec ces tarifs.</strong> Un
          point se retire plus cher qu’il ne s’achète. Achat : {prices.buy}. Retrait :{" "}
          {prices.sell}.
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button onClick={submit} disabled={!valid || pending}>
          {pending ? "Enregistrement…" : "Enregistrer les tarifs"}
        </Button>
        {!valid && (
          <p className="text-sm text-destructive">
            Vérifiez les valeurs : nombres entiers plus grands que 0 et mise max ≥ mise min.
          </p>
        )}
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
