import React, { useState, useImperativeHandle, forwardRef } from "react";
import { router, useRoute } from "@shared/ui";
import UserFormFields from "./UserFormFields";

const AddUser = forwardRef(
  (
    {
      onClose,
      roles = [],
      branches = [],
      departments = [],
      designations = [],
      setParentLoading,
    },
    ref
  ) => {
    const route = useRoute();
    const defaultValues = {
      name: "",
      email: "",
      password: "",
      phone: "",
      country: "",
      state: "",
      city: "",
      postal_or_zip_code: "",
      permanent_address: "",
      current_address: "",
      dob: "",
      joining_date: "",
      hiring_date: "",
      leaving_date: "",
      notes: "",
      notes_private: "",
      status: "active",
      reference_name: "",
      reference__phone: "",
      branch_id: null,
      department_id: null,
      designation_id: null,
      role_id: null,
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
      router.post(route("user.store"), values, {
        preserveScroll: true,
        onSuccess: () => {
          setValues(defaultValues);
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
        mode="add"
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

export default AddUser;
