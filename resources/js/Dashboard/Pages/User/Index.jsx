import { useState, useEffect, useRef, lazy, Suspense } from "react";
import {
  Link,
  router,
  usePage, // InertiaJS
  useRoute, // ziggy routing
  Breadcrumb,
  notification,
  Drawer,
  Modal,
  Button,
} from "@shared/ui";
import SimpleBar from "simplebar-react";
import "simplebar-react/dist/simplebar.min.css";

// Lazy-load components
const UsersTable = lazy(() => import("@component/User/UsersTable"));
const AddUser = lazy(() => import("@component/User/AddUser"));
const EditUser = lazy(() => import("@component/User/EditUser"));
const ViewUser = lazy(() => import("@component/User/ViewUser"));
const Media = lazy(() => import("@component/Media/Index"));
const EditUserColumn = lazy(() => import("@component/User/EditUserColumn"));

const Index = ({ users, roles, branches, departments, designations }) => {
  const route = useRoute();
  const [loading, setLoading] = useState(false);

  const [open, setOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState("add");
  const [selectedUser, setSelectedUser] = useState(null);
  const showDrawer = (mode, data = null) => {
    setDrawerMode(mode);
    setSelectedUser(data);
    setOpen(true);
  };
  const onClose = () => {
    setOpen(false);
    setSelectedUser(null);
  };

  const childRef = useRef();
  const handleParentSubmit = () => {
    if (childRef.current) {
      childRef.current.submitForm();
    }
  };
  const { flash, errors } = usePage().props;
  const [api, contextHolder] = notification.useNotification();
  useEffect(() => {
    if (flash.message) {
      api.success({
        message: "Success",
        description: flash.message,
        placement: "topRight",
      });
    }
  }, [flash]);
  useEffect(() => {
    if (errors && Object.keys(errors).length > 0) {
      Object.entries(errors).forEach(([field, messages]) => {
        const errorText = Array.isArray(messages)
          ? messages.join(", ")
          : messages;
        api.error({
          message: "Validation Error",
          description: errorText,
          placement: "topRight",
        });
      });
    }
  }, [errors]);
  {
    /** Flash Messages End */
  }
  return (
    <>
      {contextHolder}
      <div className="container-fluid p-0">
        <div className="d-flex justify-content-between align-items-center ps-2 pe-2 mt-2">
          <Breadcrumb
            className="breadCrumb"
            items={[{ title: <Link href="/">Home</Link> }, { title: "User" }]}
          />
          <button
            className="btn btn-primary btn-sm"
            onClick={() => showDrawer("add")}
          >
            Add User
          </button>
        </div>
        <div className="ag-grid-wrapper">
          <Suspense
            fallback={
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  height: "100%",
                }}
              >
                Loading...
              </div>
            }
          >
            <UsersTable users={users} showDrawer={showDrawer} />
          </Suspense>
        </div>
      </div>
      {/* Centered Animated Modal for Add User, Edit User & Inline Column Edit */}
      <Modal
        title={
          drawerMode === "add"
            ? "Add User"
            : drawerMode === "edit"
            ? "Edit User"
            : "Edit Inline Column Value"
        }
        open={open && ["add", "edit", "EditUserColumn"].includes(drawerMode)}
        onCancel={onClose}
        maskClosable={false}
        centered
        destroyOnClose
        width={drawerMode === "EditUserColumn" ? 560 : 960}
        footer={[
          <Button key="cancel" disabled={loading} onClick={onClose}>
            Cancel
          </Button>,
          <Button key="submit" type="primary" loading={loading} onClick={handleParentSubmit}>
            {drawerMode === "add" ? "Add User" : "Save Changes"}
          </Button>,
        ]}
      >
        <Suspense fallback={<div style={{ padding: 24, textAlign: "center" }}>Loading form...</div>}>
          {open && drawerMode === "add" && (
            <SimpleBar autoHide={false} style={{ maxHeight: "72vh", paddingRight: 12 }}>
              <AddUser
                setParentLoading={setLoading}
                ref={childRef}
                onClose={onClose}
                roles={roles}
                branches={branches}
                departments={departments}
                designations={designations}
              />
            </SimpleBar>
          )}
          {open && drawerMode === "edit" && (
            <SimpleBar autoHide={false} style={{ maxHeight: "72vh", paddingRight: 12 }}>
              <EditUser
                onClose={onClose}
                data={selectedUser}
                setParentLoading={setLoading}
                ref={childRef}
                roles={roles}
                branches={branches}
                departments={departments}
                designations={designations}
              />
            </SimpleBar>
          )}
          {open && drawerMode === "EditUserColumn" && (
            <EditUserColumn
              setParentLoading={setLoading}
              ref={childRef}
              field={selectedUser?.field}
              value={selectedUser?.value}
              id={selectedUser?.id}
              roles={roles}
              branches={branches}
              departments={departments}
              designations={designations}
              onClose={onClose}
            />
          )}
        </Suspense>
      </Modal>

      {/* Animated Drawer for View User & Media */}
      <Drawer
        title={drawerMode === "view" ? "View User" : "Add | Edit Media"}
        closable={false}
        placement="left"
        width={"85%"}
        onClose={onClose}
        open={open && ["view", "media"].includes(drawerMode)}
        maskClosable={false}
        extra={
          <Button type="primary" size="small" onClick={onClose}>
            Close
          </Button>
        }
      >
        <Suspense fallback={<div>Loading...</div>}>
          {open &&
            (drawerMode === "view" ? (
              <ViewUser
                onClose={onClose}
                data={selectedUser}
                setParentLoading={setLoading}
                ref={childRef}
                branches={branches}
                departments={departments}
                designations={designations}
              />
            ) : drawerMode === "media" ? (
              <Media
                onClose={onClose}
                data={selectedUser}
                ownerType="user"
                ownerId={selectedUser?.id}
                setParentLoading={setLoading}
                ref={childRef}
              />
            ) : null)}
        </Suspense>
      </Drawer>
    </>
  );
};
export default Index;
