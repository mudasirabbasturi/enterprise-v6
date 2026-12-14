import React, { useState, useImperativeHandle, forwardRef } from "react";
import { router, useRoute } from "@shared/ui";
import UserFormFields from "./UserFormFields";

const EditUser = forwardRef(
  (
    {
      onClose,
      roles = [],
      branches = [],
      departments = [],
      designations = [],
      setParentLoading,
      data,
    },
    ref
  ) => {
    const route = useRoute();
    const defaultValues = {
      id: data?.id || null,
      name: data?.name || "",
      email: data?.email || "",
      password: "",
      phone: data?.phone || "",
      country: data?.country || "",
      state: data?.state || "",
      city: data?.city || "",
      postal_or_zip_code: data?.postal_or_zip_code || "",
      permanent_address: data?.permanent_address || "",
      current_address: data?.current_address || "",
      dob: data?.dob || "",
      joining_date: data?.joining_date || "",
      hiring_date: data?.hiring_date || "",
      leaving_date: data?.leaving_date || "",
      notes: data?.notes || "",
      notes_private: data?.notes_private || "",
      status: data?.status || "active",
      reference_name: data?.reference_name || "",
      reference__phone: data?.reference__phone || "",
      branch_id: data?.branch_id || null,
      department_id: data?.department_id || null,
      designation_id: data?.designation_id || null,
      role_id: data?.role_id || null,
    };

    const [loading, setLoading] = useState(false);
    const [values, setValues] = useState(defaultValues);

    const onChangeValue = (key, value) => {
      setValues((prev) => {
        const updated = { ...prev, [key]: value };
        if (key === "branch_id") {
          updated.department_id = null;
          updated.designation_id = null;
        }
        if (key === "department_id") {
          updated.designation_id = null;
        }
        return updated;
      });
    };

    const handleSubmit = () => {
      setLoading(true);
      setParentLoading?.(true);
      const payload = { ...values };
      if (!payload.password) {
        delete payload.password;
      }
      router.put(route("user.update", values.id), payload, {
        preserveScroll: true,
        onSuccess: () => {
          onClose();
        },
        onError: () => {
          setParentLoading?.(false);
          setLoading(false);
        },
        onFinish: () => {
          setParentLoading?.(false);
          setLoading(false);
        },
      });
    };

    useImperativeHandle(ref, () => ({
      submitForm: handleSubmit,
    }));

    return (
      <UserFormFields
        mode="edit"
        values={values}
        onChangeValue={onChangeValue}
        roles={roles}
        branches={branches}
        departments={departments}
        designations={designations}
        loading={loading}
      />
    );
  }
);

export default EditUser;
