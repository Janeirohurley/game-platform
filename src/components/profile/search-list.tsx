"use client";

import { useState, type ReactElement, type ReactNode } from "react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "cn";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "");

/** A button opening a list with a search; accents do not matter. */
export function SearchList({
  trigger,
  children,
  label,
  options,
  selected,
  onSelect,
}: {
  trigger: ReactElement;
  children: ReactNode;
  label: string;
  options: () => { code: string; name: string }[];
  selected?: string;
  onSelect: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn(
          ARCADE_FONTS,
          "w-[min(326px,calc(100vw-24px))] rounded-2xl bg-white p-1.5 text-[#14102b]",
        )}
      >
        <Command
          label={label}
          className="bg-white p-0 text-[#14102b]"
          filter={(value, search) => (plain(value).includes(plain(search.toLowerCase())) ? 1 : 0)}
        >
          <CommandInput placeholder="Chercher" className="text-base" />
          <CommandList className="mt-1">
            <CommandEmpty>Rien à ce nom.</CommandEmpty>
            {options().map(({ code, name }) => (
              <CommandItem
                key={code}
                value={`${name} ${code}`.toLowerCase()}
                data-checked={code === selected}
                className="min-h-11 rounded-xl! px-3 text-base font-medium data-selected:bg-[#ffd54a] data-selected:text-[#14102b]"
                onSelect={() => {
                  onSelect(code);
                  setOpen(false);
                }}
              >
                {name}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
