import IframePage from "../components/IframePage";

export default function TheTown() {
  return <IframePage src="/the-town.html" title="The Town Card" testId="thetown-iframe" showLoader={false} />;
}
