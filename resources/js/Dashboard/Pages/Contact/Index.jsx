import { useState, useEffect } from "react";
import {
    AgGridReact,
    gridTheme,
    defaultColDef,
    sideBarConfig,
    gridOptionsConfig,
} from "@agConfig/AgGridConfig";

import { Breadcrumb, Modal, Descriptions, message } from "antd";
import { CheckCircleFilled, EyeOutlined, DeleteOutlined } from "@ant-design/icons";
import { Link, router } from "@inertiajs/react";
import axios from "axios";

const Index = ({ contactEmail }) => {
    const [rowData, setRowData] = useState([]);
    const [colDefs, setColDefs] = useState([]);
    const [gridApi, setGridApi] = useState(null);
    const [gridColumnApi, setGridColumnApi] = useState(null);

    const [isModalVisible, setIsModalVisible] = useState(false);
    const [selectedContact, setSelectedContact] = useState(null);
    
    // Custom popup state
    const [actionPopup, setActionPopup] = useState({ visible: false, type: null, id: null });

    const handleView = (data) => {
        setSelectedContact(data);
        setIsModalVisible(true);
    };

    const handleModalClose = () => {
        setIsModalVisible(false);
        setSelectedContact(null);
    };

    const confirmMarkAsRead = (id) => {
        setActionPopup({ visible: true, type: 'markRead', id });
    };

    const confirmDelete = (id) => {
        setActionPopup({ visible: true, type: 'delete', id });
    };

    const executeAction = async () => {
        const { type, id } = actionPopup;
        if (!id) return;

        if (type === 'markRead') {
            try {
                const response = await axios.post(route('contact.markAsRead', id));
                if (response.data.success) {
                    setRowData(prevData => prevData.map(row => 
                        row.id === id ? { ...row, is_read: 1 } : row
                    ));
                    message.success("Contact marked as read successfully!");
                }
            } catch (error) {
                console.error("Error marking as read:", error);
                message.error("Failed to mark as read.");
            }
        } else if (type === 'delete') {
            try {
                const response = await axios.delete(route('contact.destroy', id));
                if (response.data.success) {
                    setRowData(prevData => prevData.filter(row => row.id !== id));
                    message.success("Contact deleted successfully!");
                }
            } catch (error) {
                console.error("Error deleting contact:", error);
                message.error("Failed to delete contact.");
            }
        }
        setActionPopup({ visible: false, type: null, id: null });
    };

    useEffect(() => {
        setRowData(contactEmail);
        setColDefs([
            {
                headerName: "Actions & Status",
                field: "id",
                width: 200,
                cellRenderer: (params) => {
                    return (
                        <div className="d-flex align-items-center gap-2">
                            <button
                                className="btn btn-sm btn-primary d-flex align-items-center"
                                onClick={() => params.handleView(params.data)}
                                title="View"
                            >
                                <EyeOutlined />
                            </button>
                            {params.data.is_read === 1 ? (
                                <button className="btn btn-sm btn-success d-flex align-items-center" title="Read">
                                    <CheckCircleFilled />
                                </button>
                            ) : (
                                <button
                                    className="btn btn-sm btn-warning d-flex align-items-center"
                                    onClick={() => params.confirmMarkAsRead(params.data.id)}
                                    title="Mark as Read"
                                >
                                    <CheckCircleFilled />
                                </button>
                            )}
                            <button
                                className="btn btn-sm btn-danger d-flex align-items-center"
                                onClick={() => params.confirmDelete(params.data.id)}
                                title="Delete"
                            >
                                <DeleteOutlined />
                            </button>
                        </div>
                    );
                },
                cellRendererParams: {
                    handleView: handleView,
                    confirmMarkAsRead: confirmMarkAsRead,
                    confirmDelete: confirmDelete,
                }
            },
            {
                headerName: "Name",
                field: "name",
            },
            {
                headerName: "Email",
                field: "email",
            },
            {
                headerName: "Phone",
                field: "phone",
            },
            {
                headerName: "Service",
                field: "service",
            },
            {
                headerName: "Project Details",
                field: "project_details",
            },
            {
                headerName: "IP Address",
                field: "ip_address",
            },
            {
                headerName: "User Agent",
                field: "user_agent",
            },
        ]);
    }, [contactEmail]);

    const onGridReady = (params) => {
        setGridApi(params.api);
        setGridColumnApi(params.columnApi);
    };

    return (
        <>
            <div className="container-fluid p-0">
                <div className="d-flex justify-content-between align-items-center ps-2 pe-2 mt-2">
                    <Breadcrumb
                        className="breadCrumb"
                        items={[{ title: <Link href="/">Home</Link> }, { title: "Contacts Email" }]}
                    />
                </div>
            </div>
            <div className="ag-grid-wrapper">
                <AgGridReact
                    theme={gridTheme}
                    rowData={rowData}
                    columnDefs={colDefs}
                    defaultColDef={defaultColDef}
                    sideBar={sideBarConfig}
                    gridOptions={gridOptionsConfig}
                    onGridReady={onGridReady}
                />
            </div>

            <Modal
                title="Contact Details"
                open={isModalVisible}
                onCancel={handleModalClose}
                footer={null}
                width={700}
            >
                {selectedContact && (
                    <Descriptions bordered column={1} size="small">
                        <Descriptions.Item label="Name">{selectedContact.name}</Descriptions.Item>
                        <Descriptions.Item label="Email">{selectedContact.email}</Descriptions.Item>
                        <Descriptions.Item label="Phone">{selectedContact.phone}</Descriptions.Item>
                        <Descriptions.Item label="Service">{selectedContact.service}</Descriptions.Item>
                        <Descriptions.Item label="Project Details">{selectedContact.project_details}</Descriptions.Item>
                        <Descriptions.Item label="Status">
                            {selectedContact.is_read === 1 ? (
                                <span className="bg-success" style={{ padding: "4px", borderRadius: "0", color: "white" }}>Read</span>
                            ) : (
                                <span className="bg-danger" style={{ padding: "4px", borderRadius: "0", color: "white" }}>Unread</span>
                            )}
                        </Descriptions.Item>
                        <Descriptions.Item label="IP Address">{selectedContact.ip_address}</Descriptions.Item>
                        <Descriptions.Item label="User Agent">{selectedContact.user_agent}</Descriptions.Item>
                    </Descriptions>
                )}
            </Modal>

            {/* Custom Simple Popup Overlay */}
            {actionPopup.visible && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', 
                    backgroundColor: 'rgba(0,0,0,0.4)', zIndex: 9999, 
                    display: 'flex', justifyContent: 'center', alignItems: 'center'
                }}>
                    <div className="bg-white p-4 rounded shadow-lg" style={{ minWidth: '350px' }}>
                        <h5 className="mb-3">
                            {actionPopup.type === 'delete' ? 'Confirm Delete' : 'Confirm Action'}
                        </h5>
                        <p className="mb-4 text-muted">
                            {actionPopup.type === 'delete' 
                                ? 'Are you sure you want to delete this contact submission? This cannot be undone.' 
                                : 'Are you sure you want to mark this submission as read?'}
                        </p>
                        <div className="d-flex justify-content-end gap-2">
                            <button 
                                className="btn btn-light border" 
                                onClick={() => setActionPopup({ visible: false, type: null, id: null })}
                            >
                                Cancel
                            </button>
                            <button 
                                className={`btn ${actionPopup.type === 'delete' ? 'btn-danger' : 'btn-success'}`}
                                onClick={executeAction}
                            >
                                {actionPopup.type === 'delete' ? 'Yes, Delete' : 'Yes, Mark Read'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default Index;