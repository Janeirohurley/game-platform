"use client";

import type { ReactNode } from "react";
import Form from "next/form";

import { cn } from "cn";
import { AdminIcon } from "./icons";
import { FIELD } from "./ui";

/** The filters are the address of the page. A list applies as soon as it changes. */
export function Filters({
  action,
  keep = {},
  className,
  children,
}: {
  action: string;
  /** Other filters of the page, which stay. */
  keep?: Record<string, string | undefined>;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Form
      action={action}
      onChange={(event) => {
        if (event.target instanceof HTMLSelectElement) event.currentTarget.requestSubmit();
      }}
      className={className}
    >
      {Object.entries(keep).map(
        ([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />,
      )}
      {children}
    </Form>
  );
}

export function SearchField({
  value,
  placeholder,
  className,
}: {
  value: string;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <input
        key={value}
        type="search"
        name="q"
        defaultValue={value}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={120}
        className={cn(FIELD, "h-11 pl-11 [&::-webkit-search-cancel-button]:hidden")}
      />
      <button
        type="submit"
        aria-label="Chercher"
        className="absolute inset-y-0 left-0 grid w-11 cursor-pointer place-items-center rounded-xl text-[#6b6380] outline-[#5b3fd0] focus-visible:outline-3"
      >
        <AdminIcon name="search" />
      </button>
    </div>
  );
}

export interface Option {
  value: string;
  label: string;
}

export function SelectField({
  name,
  label,
  value,
  options,
  className,
}: {
  name: string;
  label: string;
  value: string;
  options: Option[];
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select
        key={value}
        name={name}
        aria-label={label}
        defaultValue={value}
        className={cn(FIELD, "h-11 cursor-pointer appearance-none truncate pr-8 max-lg:pl-3")}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <AdminIcon
        name="open"
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 lg:right-3 text-[#6b6380]"
      />
    </div>
  );
}
