import React, { useState, useImperativeHandle, forwardRef } from "react";
import { useRoute, usePage } from "@shared/ui";
import NProgress from "nprogress";
import axios from "axios";
import ProjectFormFields from "./ProjectFormFields";

const EditProject = forwardRef(
  (
    {
      project: selectedProject,
      onClose,
      clients,
      setParentLoading,
      api,
      setRowData,
    },
    ref
  ) => {
    const { props } = usePage();
    const userPermissions = props?.auth?.user?.role?.permissions ?? [];
    const hasPerm = (permName) =>
      Array.isArray(userPermissions) &&
      userPermissions.some((perm) => perm.name === permName);

    const perms = {
      title: hasPerm("Update Project Title"),
      address: hasPerm("Update Project Address"),
      clientAdmin: hasPerm("Update Client Admin"),
      client: hasPerm("Update Project Client"),
      pricing: hasPerm("Update Project Pricing"),
      area: hasPerm("Update Project Area"),
      constructionType: hasPerm("Update Construction Type"),
      lineItemsPricing: hasPerm("Update LineItems Pricing"),
      floorNumber: hasPerm("Update Floor Number"),
      mainScope: hasPerm("Update Main Scope"),
      scopeDetails: hasPerm("Update Scope Details"),
      template: hasPerm("Update Project Template"),
      initLink: hasPerm("Update Initial Link"),
      finalLink: hasPerm("Update Final Link"),
      adminNotes: hasPerm("Update Admin Notes"),
      estimatorNotes: hasPerm("Update Estimator Notes"),
      clientAdminNotes: hasPerm("Update ClientAdmin Notes"),
      budget: hasPerm("Update Budget"),
      deduction: hasPerm("Update Deduction"),
      dueDate: hasPerm("Update Due Date"),
      points: hasPerm("Update Project Points"),
      status: hasPerm("Update Project Status"),
      source: hasPerm("Update Project Source"),
      previewStatus: hasPerm("Update Preview Status"),
    };

    const route = useRoute();
    const defaultValues = {
      id: selectedProject.id,
      project_title: selectedProject.project_title,
      project_address: selectedProject.project_address,
      client_name_for_admin: selectedProject.client_name_for_admin,
      client_id: selectedProject.client_id,
      project_pricing: selectedProject.project_pricing,
      project_area: selectedProject.project_area,
      project_construction_type: selectedProject.project_construction_type,
      project_line_items_pricing: selectedProject.project_line_items_pricing,
      project_floor_number: selectedProject.project_floor_number,
      project_main_scope: selectedProject.project_main_scope,
      project_scope_details: selectedProject.project_scope_details,
      project_template: selectedProject.project_template,
      project_init_link: selectedProject.project_init_link,
      project_final_link: selectedProject.project_final_link,
      project_admin_notes: selectedProject.project_admin_notes,
      project_notes_estimator: selectedProject.project_notes_estimator,
      notes_private: selectedProject.notes_private,
      notes: selectedProject.notes || "",
      budget_total: selectedProject.budget_total || null,
      deduction_amount: selectedProject.deduction_amount || null,
      project_due_date: selectedProject.project_due_date || null,
      project_points: selectedProject.project_points || null,
      project_source: selectedProject.project_source || "InSource",
      project_status: selectedProject.project_status || "Pending",
      preview_status: selectedProject.preview_status || "active",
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

        const { data } = await axios.put(
          route("project.update", values.id),
          values
        );

        setValues(defaultValues);
        onClose();

        if (data.project) {
          api.success({
            message: "Success",
            description: data.message || "Project updated successfully",
            placement: "topRight",
          });
          setRowData?.((prev) =>
            prev.map((row) => (row.id === data.project.id ? data.project : row))
          );
        }
      } catch (error) {
        console.error(error.response?.data);
        api.error({
          message: "Error",
          description:
            error.response?.data?.message || "Failed to update project",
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
        mode="edit"
        values={values}
        onChangeValue={onChangeValue}
        clients={clients}
        loading={loading}
        perms={perms}
      />
    );
  }
);

export default EditProject;
