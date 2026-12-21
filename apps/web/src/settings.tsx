import { useState } from "react";
import type { Address, Profile } from "./api";
export function Settings({
  profile,
  addresses,
  save,
}: {
  profile: Profile;
  addresses: Address[];
  save: (path: string, method: string, data?: object) => Promise<boolean>;
}) {
  const [edit, setEdit] = useState<Address>();
  return (
    <div className="stack">
      <h2>Your profile</h2>
      <form
        className="paper stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void save("profile", "PATCH", {
            diet: f.get("diet"),
            default_budget_rupees: Number(f.get("budget")),
            allergens: f.getAll("allergens"),
          });
        }}
      >
        <div className="pair">
          <label>
            Diet
            <select name="diet" defaultValue={profile.diet}>
              {["veg", "jain", "eggetarian", "nonveg"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Usual budget (₹)
            <input
              type="number"
              required
              name="budget"
              min="1"
              max="100000"
              defaultValue={profile.default_budget_rupees}
            />
          </label>
        </div>
        <fieldset>
          <legend>Allergens to exclude</legend>
          <div className="chips">
            {[
              "peanut",
              "tree_nut",
              "dairy",
              "gluten",
              "soy",
              "egg",
              "shellfish",
            ].map((a) => (
              <label key={a}>
                <input
                  type="checkbox"
                  name="allergens"
                  value={a}
                  defaultChecked={profile.allergens.includes(a)}
                />
                {a.replace("_", " ")}
              </label>
            ))}
          </div>
        </fieldset>
        <small>
          Chat restrictions can further narrow these choices for this session.
        </small>
        <button className="primary">Save preferences</button>
      </form>
      <h2>Delivery addresses</h2>
      {addresses.map((a) => (
        <div className="paper" key={a.id}>
          <strong>
            {a.label} {a.is_default ? "· Default" : ""}
          </strong>
          <p>
            {a.address_line}, {a.city}
          </p>
          <div className="chips">
            <button onClick={() => setEdit(a)}>Edit</button>
            {!a.is_default && (
              <button
                onClick={() =>
                  save("addresses/" + a.id, "PATCH", { is_default: true })
                }
              >
                Set default
              </button>
            )}
            <button
              onClick={() => {
                if (confirm("Delete this address?")) {
                  setEdit(undefined);
                  void save("addresses/" + a.id, "DELETE");
                }
              }}
            >
              Delete
            </button>
          </div>
        </div>
      ))}
      <form
        className="paper stack"
        key={edit?.id ?? "new"}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          const ok = await save(
            edit ? "addresses/" + edit.id : "addresses",
            edit ? "PATCH" : "POST",
            {
              label: f.get("label"),
              address_line: f.get("line"),
              city: f.get("city"),
              latitude: Number(f.get("lat")),
              longitude: Number(f.get("lng")),
              ...(f.has("default") ? { is_default: true } : {}),
            },
          );
          if (ok) {
            form.reset();
            setEdit(undefined);
          }
        }}
      >
        <strong>{edit ? "Edit address" : "New address"}</strong>
        <div className="pair">
          <label>
            Label
            <input
              name="label"
              required
              placeholder="Home"
              defaultValue={edit?.label}
            />
          </label>
          <label>
            City
            <select name="city" defaultValue={edit?.city}>
              {[
                "Bengaluru",
                "Mumbai",
                "Delhi",
                "Hyderabad",
                "Chennai",
                "Pune",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Street address
          <input
            name="line"
            required
            maxLength={250}
            defaultValue={edit?.address_line}
          />
        </label>
        <div className="pair">
          <label>
            Latitude
            <input
              name="lat"
              type="number"
              min="-90"
              max="90"
              step="any"
              required
              defaultValue={edit?.latitude}
            />
          </label>
          <label>
            Longitude
            <input
              name="lng"
              type="number"
              min="-180"
              max="180"
              step="any"
              required
              defaultValue={edit?.longitude}
            />
          </label>
        </div>
        <label>
          <input
            name="default"
            type="checkbox"
            defaultChecked={edit?.is_default}
          />{" "}
          Make default
        </label>
        <button className="primary">Save address</button>
        {edit && (
          <button type="button" onClick={() => setEdit(undefined)}>
            Cancel edit
          </button>
        )}
      </form>
    </div>
  );
}
