import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function BannerFormField(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <Label>{props.label}</Label>
      <Input
        className="mt-1"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}
