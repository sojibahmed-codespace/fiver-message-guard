import { PageHeader } from "@/components/admin/styles";
import { getSettings } from "@/lib/data";
import SettingsForm from "./SettingsForm";

export default async function SettingsAdmin() {
  const settings = await getSettings();
  return (
    <>
      <PageHeader title="Site settings" description="Text shown on the public pages." />
      <SettingsForm settings={settings} />
    </>
  );
}
