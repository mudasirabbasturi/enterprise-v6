import React, { useState, useImperativeHandle, forwardRef } from "react";
import { useRoute, usePage } from "@shared/ui";
import axios from "axios";
import NProgress from "nprogress";
import ProjectFormFields from "./ProjectFormFields";

const AddProject = forwardRef(
  ({ onClose, clients, setParentLoading, api, setRowData }, ref) => {
    const { props } = usePage();
    const userPermissions = props?.auth?.user?.role?.permissions ?? [];
    const hasPerm = (permName) =>
      Array.isArray(userPermissions) &&
      userPermissions.some((perm) => perm.name === permName);

    const perms = {
      title: hasPerm("Add Project Title"),
      address: hasPerm("Add Project Address"),
      clientAdmin: hasPerm("Add Client Admin"),
      client: hasPerm("Add Project Client"),
      pricing: hasPerm("Add Project Pricing"),
      area: hasPerm("Add Project Area"),
      constructionType: hasPerm("Add Construction Type"),
      lineItemsPricing: hasPerm("Add LineItems Pricing"),
      floorNumber: hasPerm("Add Floor Number"),
      mainScope: hasPerm("Add Main Scope"),
      scopeDetails: hasPerm("Add Scope Details"),
      template: hasPerm("Add Project Template"),
      initLink: hasPerm("Add Initial Link"),
      finalLink: hasPerm("Add Final Link"),
      adminNotes: hasPerm("Add Admin Notes"),
      estimatorNotes: hasPerm("Add Estimator Notes"),
      clientAdminNotes: hasPerm("Add ClientAdmin Notes"),
      budget: hasPerm("Add Budget"),
      deduction: hasPerm("Add Deduction"),
      dueDate: hasPerm("Add Due Date"),
      points: hasPerm("Add Project Points"),
      status: hasPerm("Add Project Status"),
      source: hasPerm("Add Project Source"),
      previewStatus: hasPerm("Add Preview Status"),
    };

    const route = useRoute();
    const defaultValues = {
      project_title: "",
      project_address: "",
      client_name_for_admin: "",
      client_id: "",
      project_pricing: "",
      project_area: "",
      project_construction_type: "",
      project_line_items_pricing: "",
      project_floor_number: "",
      project_main_scope: "",
      project_scope_details: "",
      project_template: "",
      project_init_link: "",
      project_final_link: "",
      project_admin_notes: "",
      project_notes_estimator: "",
      notes_private: "",
      notes: "",
      budget_total: null,
      deduction_amount: null,
      project_due_date: null,
      project_points: null,
      project_source: "InSource",
      project_status: "Pending",
      preview_status: "active",
    };

    const [loading, setLoading] = useState(false);
    const [values, setValues] = useState(defaultValues);

    const onChangeValue = (key, value) => {
      setValues((prev) => ({
        ...prev,
        [key]: value,
      }));
    };

    const handleSubmit = async () => {
      try {
        NProgress.start();
        setLoading(true);
        setParentLoading?.(true);
        const { data } = await axios.post(route("project.store"), values);
        setValues(defaultValues);
        onClose();
        if (data.project) {
          api.success({
            message: "Success",
            description: data.message,
            placement: "topRight",
          });
          setRowData((prev) => [data.project, ...prev]);
        }
      } catch (error) {
        console.log(error.response?.data);
        api.error({
          message: "Error",
          description:
            error.response?.data?.message || "Failed to create project",
          placement: "topRight",
        });
      } finally {
        NProgress.done();
        setLoading(false);
        setParentLoading?.(false);
      }
    };

    useImperativeHandle(ref, () => ({
      submitForm: handleSubmit,
    }));

    return (
      <ProjectFormFields
        mode="add"
        values={values}
        onChangeValue={onChangeValue}
        clients={clients}
        loading={loading}
        perms={perms}
      />
    );
  }
);

export default AddProject;
