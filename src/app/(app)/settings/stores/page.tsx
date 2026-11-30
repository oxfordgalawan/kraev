
import { StoreManagementClient } from "@/components/store-management-client";
import { getStores } from "@/services/store-service";

export const dynamic = "force-dynamic";

export default async function StoresPage() {
  const stores = await getStores();

  return (
    <div className="p-6">
      <StoreManagementClient initialStores={stores} />
    </div>
  );
}
